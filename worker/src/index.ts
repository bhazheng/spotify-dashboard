export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }

    try {
      // 1. Health check
      if (url.pathname === "/api/health") {
        return Response.json({ status: "ok", edge: "Cloudflare Workers + D1 + R2 Local Active" }, { headers: CORS_HEADERS });
      }

      // 2. R2: Backup & Storage of Raw ZIP files
      if (url.pathname === "/api/vault/backup-zip" && (request.method === "PUT" || request.method === "POST")) {
        const key = `backups/${Date.now()}_my_spotify_data.zip`;
        const body = await request.arrayBuffer();
        await env.BUCKET.put(key, body, {
          httpMetadata: { contentType: "application/zip" },
        });
        return Response.json({ success: true, key, sizeBytes: body.byteLength }, { headers: CORS_HEADERS });
      }

      // Handle Saving ML Model to R2
      if (url.pathname.startsWith("/api/vault/model/") && (request.method === "PUT" || request.method === "POST")) {
        const modelName = decodeURIComponent(url.pathname.split("/").pop() || "unknown-model");
        const key = `models/${modelName}.json`;
        const body = await request.arrayBuffer();
        
        await env.BUCKET.put(key, body, {
          httpMetadata: { contentType: "application/octet-stream" },
        });
        
        return Response.json({ success: true, key, sizeBytes: body.byteLength }, { headers: CORS_HEADERS });
      }
      
      // Handle Loading ML Model from R2
      if (url.pathname.startsWith("/api/vault/model/") && request.method === "GET") {
        const modelName = decodeURIComponent(url.pathname.split("/").pop() || "unknown-model");
        const key = `models/${modelName}.json`;
        
        const object = await env.BUCKET.get(key);
        
        if (object === null) {
          return new Response("Model Not Found", { status: 404, headers: CORS_HEADERS });
        }
        
        const headers = new Headers(CORS_HEADERS);
        object.writeHttpMetadata(headers);
        headers.set("etag", object.httpEtag);
        
        return new Response(object.body, {
          headers,
        });
      }

      // 3. D1: Aggregated Stats & Time Range Query
      if (url.pathname === "/api/vault/stats" && request.method === "GET") {
        const start = parseInt(url.searchParams.get("start") || "0", 10);
        const end = parseInt(url.searchParams.get("end") || String(Date.now()), 10);

        const [totalsRes, topArtistsRes, topTracksRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT 
              COUNT(*) as totalPlays,
              SUM(ms_played) as totalMsPlayed,
              MIN(timestamp) as minDate,
              MAX(timestamp) as maxDate
            FROM plays 
            WHERE timestamp >= ? AND timestamp <= ? AND ms_played >= 30000
          `).bind(start, end),
          env.DB.prepare(`
            SELECT 
              t.artist as name,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 30000
            GROUP BY t.artist
            ORDER BY ms DESC
            LIMIT 50
          `).bind(start, end),
          env.DB.prepare(`
            SELECT 
              t.name as name,
              t.artist as artist,
              t.id as uri,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 30000
            GROUP BY t.id
            ORDER BY ms DESC
            LIMIT 50
          `).bind(start, end),
        ]);

        const totals: any = totalsRes.results?.[0] || {};

        return Response.json(
          {
            totalPlays: totals.totalPlays || 0,
            totalMsPlayed: totals.totalMsPlayed || 0,
            firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
            lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
            topArtists: topArtistsRes.results || [],
            topTracks: topTracksRes.results || [],
            storageTarget: "cloudflare-d1",
          },
          { headers: CORS_HEADERS }
        );
      }

      // 4. D1: Artist Deep Dive
      if (url.pathname.startsWith("/api/vault/artist/") && request.method === "GET") {
        const artistName = decodeURIComponent(url.pathname.split("/").pop() || "");
        
        const [tracksRes, timelineRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT 
              t.name,
              t.id as uri,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE LOWER(t.artist) = LOWER(?) AND p.ms_played >= 30000
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 15
          `).bind(artistName),
          env.DB.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE LOWER(t.artist) = LOWER(?) AND p.ms_played >= 30000
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(artistName),
        ]);

        return Response.json(
          {
            topTracks: tracksRes.results || [],
            timeline: timelineRes.results || [],
          },
          { headers: CORS_HEADERS }
        );
      }

      // 5. D1: Batch Ingest Chunk (Safe 50-statement sub-batch chunking)
      if (url.pathname === "/api/vault/batch-ingest" && request.method === "POST") {
        const records = (await request.json()) as any[];
        if (!Array.isArray(records) || records.length === 0) {
          return Response.json({ success: true, processed: 0 }, { headers: CORS_HEADERS });
        }

        const trackStatements: D1PreparedStatement[] = [];
        const playStatements: D1PreparedStatement[] = [];

        for (let i = 0; i < records.length; i++) {
          const item = records[i];
          if (!item.ts || !item.master_metadata_track_name) continue;

          const artist = item.master_metadata_album_artist_name || "Unknown Artist";
          const trackName = item.master_metadata_track_name;
          const albumName = item.master_metadata_album_album_name || "Unknown Album";
          const trackId = item.spotify_track_uri || `local:${artist}:${trackName}`;
          const timestamp = new Date(item.ts).getTime();

          trackStatements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
              VALUES (?, ?, ?, ?)
            `).bind(trackId, trackName, artist, albumName)
          );

          playStatements.push(
            env.DB.prepare(`
              INSERT INTO plays (track_uri, timestamp, ms_played, reason_start, reason_end, platform)
              VALUES (?, ?, ?, ?, ?, ?)
            `).bind(
              trackId,
              timestamp,
              item.ms_played || 0,
              item.reason_start || "",
              item.reason_end || "",
              item.platform || ""
            )
          );
        }

        // Execute track inserts in chunks of max 50 (D1 batch limit safe)
        for (let i = 0; i < trackStatements.length; i += 50) {
          const subBatch = trackStatements.slice(i, i + 50);
          if (subBatch.length > 0) {
            await env.DB.batch(subBatch);
          }
        }

        // Execute play inserts in chunks of max 50
        for (let i = 0; i < playStatements.length; i += 50) {
          const subBatch = playStatements.slice(i, i + 50);
          if (subBatch.length > 0) {
            await env.DB.batch(subBatch);
          }
        }

        return Response.json({ success: true, processed: records.length }, { headers: CORS_HEADERS });
      }

      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    } catch (err: any) {
      console.error("[Worker Error]:", err);
      return Response.json({ error: err.message || "Internal Server Error" }, { status: 500, headers: CORS_HEADERS });
    }
  },
};
