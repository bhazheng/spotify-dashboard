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
        const sortBy = url.searchParams.get("sortBy") === "plays" ? "plays" : "ms";

        const summaryQuery = env.DB.prepare(`
          SELECT 
            COUNT(*) as totalPlays,
            COALESCE(SUM(ms_played), 0) as totalMsPlayed,
            MIN(timestamp) as minTimestamp,
            MAX(timestamp) as maxTimestamp
          FROM plays
          WHERE timestamp BETWEEN ? AND ? AND ms_played >= 30000
        `).bind(start, end);

        const topArtistsQuery = env.DB.prepare(`
          SELECT 
            t.artist as name,
            COUNT(*) as plays,
            SUM(p.ms_played) as ms,
            MAX(a.image_url) as imageUrl
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          LEFT JOIN artists a ON t.artist = a.name
          WHERE p.timestamp BETWEEN ? AND ? AND p.ms_played >= 30000
          GROUP BY t.artist
          ORDER BY ${sortBy === "plays" ? "plays" : "ms"} DESC
          LIMIT 100
        `).bind(start, end);

        const topTracksQuery = env.DB.prepare(`
          SELECT 
            t.name,
            t.artist,
            t.id as uri,
            t.album_image_url as albumImageUrl,
            t.audio_preview_url as audioPreviewUrl,
            COUNT(*) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.timestamp BETWEEN ? AND ? AND p.ms_played >= 30000
          GROUP BY t.id
          ORDER BY ${sortBy === "plays" ? "plays" : "ms"} DESC
          LIMIT 100
        `).bind(start, end);

        const [summary, topArtistsRes, topTracksRes] = await Promise.all([
          summaryQuery.first<{ totalPlays: number; totalMsPlayed: number; minTimestamp: number | null; maxTimestamp: number | null }>(),
          topArtistsQuery.all(),
          topTracksQuery.all(),
        ]);

        return Response.json(
          {
            totalPlays: summary?.totalPlays || 0,
            totalMsPlayed: summary?.totalMsPlayed || 0,
            firstPlayDate: summary?.minTimestamp ? new Date(summary.minTimestamp).toISOString() : "Unknown",
            lastPlayDate: summary?.maxTimestamp ? new Date(summary.maxTimestamp).toISOString() : "Unknown",
            topArtists: topArtistsRes.results || [],
            topTracks: topTracksRes.results || [],
          },
          { headers: CORS_HEADERS }
        );
      }

      // 4. D1: Artist Deep Dive & Obsession Timeline
      if (url.pathname.startsWith("/api/vault/artist/") && request.method === "GET") {
        const rawArtist = url.pathname.replace("/api/vault/artist/", "");
        const artistName = decodeURIComponent(rawArtist);

        const tracksRes = await env.DB.prepare(`
          SELECT t.name, t.id as uri, COUNT(*) as plays, SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE t.artist = ? AND p.ms_played >= 30000
          GROUP BY t.name
          ORDER BY plays DESC
          LIMIT 15
        `).bind(artistName).all();

        const timelineRes = await env.DB.prepare(`
          SELECT 
            strftime('%Y-%m', timestamp / 1000, 'unixepoch') as ym,
            COUNT(*) as plays
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE t.artist = ? AND p.ms_played >= 30000
          GROUP BY ym
          ORDER BY ym ASC
        `).bind(artistName).all();

        return Response.json(
          {
            topTracks: tracksRes.results || [],
            timeline: timelineRes.results || [],
          },
          { headers: CORS_HEADERS }
        );
      }

      // 5. D1: Batch Ingest Chunk
      if (url.pathname === "/api/vault/batch-ingest" && request.method === "POST") {
        const records = (await request.json()) as any[];
        const statements: D1PreparedStatement[] = [];

        for (const item of records) {
          if (!item.ts || !item.master_metadata_track_name) continue;

          const artist = item.master_metadata_album_artist_name || "Unknown Artist";
          const trackName = item.master_metadata_track_name;
          const albumName = item.master_metadata_album_album_name || "Unknown Album";
          const trackId = item.spotify_track_uri || `local:${artist}:${trackName}`;
          const timestamp = new Date(item.ts).getTime();

          statements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
              VALUES (?, ?, ?, ?)
            `).bind(trackId, trackName, artist, albumName)
          );

          statements.push(
            env.DB.prepare(`
              INSERT INTO plays (track_uri, timestamp, ms_played, reason_start, reason_end, platform)
              VALUES (?, ?, ?, ?, ?, ?)
            `).bind(
              trackId,
              timestamp,
              item.ms_played,
              item.reason_start || "",
              item.reason_end || "",
              item.platform || ""
            )
          );
        }

        if (statements.length > 0) {
          await env.DB.batch(statements);
        }

        return Response.json({ success: true, processed: records.length }, { headers: CORS_HEADERS });
      }

      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    } catch (err: any) {
      return Response.json({ error: err.message || "Internal Server Error" }, { status: 500, headers: CORS_HEADERS });
    }
  },
};

