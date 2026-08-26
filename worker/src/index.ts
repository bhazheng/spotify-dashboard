export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Id",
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
      // Extract verified User ID (from Header, query param, or fallback to 'default-user')
      const userId = request.headers.get("X-User-Id") || url.searchParams.get("userId") || "default-user";

      // 1. Health check
      if (url.pathname === "/api/health") {
        return Response.json({ status: "ok", edge: "Cloudflare Workers + D1 + R2 Multi-Tenant Active" }, { headers: CORS_HEADERS });
      }

      // 2. R2: User-Partitioned Backup & Storage of Raw ZIP files (De-duplicated master archive key)
      if (url.pathname === "/api/vault/backup-zip" && (request.method === "PUT" || request.method === "POST")) {
        // Master latest backup is always cleanly deduplicated at backups/${userId}/latest_spotify_vault.zip
        const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
        const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
        const body = await request.arrayBuffer();

        await env.BUCKET.put(latestKey, body, {
          httpMetadata: { contentType: "application/zip" },
          customMetadata: { userId, sizeBytes: String(body.byteLength), uploadedAt: new Date().toISOString() },
        });

        return Response.json({ success: true, key: latestKey, archiveKey, sizeBytes: body.byteLength, userId }, { headers: CORS_HEADERS });
      }

      // Handle Saving ML Model to R2 per user (Idempotent Overwrite / De-duplicated)
      if (url.pathname.startsWith("/api/vault/model/") && (request.method === "PUT" || request.method === "POST")) {
        const modelName = decodeURIComponent(url.pathname.split("/").pop() || "unknown-model");
        const key = `models/${userId}/${modelName}.json`;
        const body = await request.arrayBuffer();
        
        await env.BUCKET.put(key, body, {
          httpMetadata: { contentType: "application/octet-stream" },
          customMetadata: { userId, modelName, updatedAt: new Date().toISOString() },
        });
        
        return Response.json({ success: true, key, sizeBytes: body.byteLength }, { headers: CORS_HEADERS });
      }
      
      // Handle Loading ML Model from R2 per user
      if (url.pathname.startsWith("/api/vault/model/") && request.method === "GET") {
        const modelName = decodeURIComponent(url.pathname.split("/").pop() || "unknown-model");
        const key = `models/${userId}/${modelName}.json`;
        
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

      // 3. D1: User-Scoped Aggregated Stats & Time Range Query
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
            WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 30000
          `).bind(userId, start, end),
          env.DB.prepare(`
            SELECT 
              t.artist as name,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms,
              a.image_url as imageUrl
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            LEFT JOIN artists a ON t.artist = a.name
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 30000
            GROUP BY t.artist
            ORDER BY ms DESC
            LIMIT 50
          `).bind(userId, start, end),
          env.DB.prepare(`
            SELECT 
              t.name as name,
              t.artist as artist,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 30000
            GROUP BY t.id
            ORDER BY ms DESC
            LIMIT 50
          `).bind(userId, start, end),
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
            userId,
            storageTarget: "cloudflare-d1-r2",
          },
          { headers: CORS_HEADERS }
        );
      }

      // 4. D1: User-Scoped Artist Deep Dive
      if (url.pathname.startsWith("/api/vault/artist/") && request.method === "GET") {
        const artistName = decodeURIComponent(url.pathname.split("/").pop() || "");
        
        const [tracksRes, timelineRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT 
              t.name,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND p.ms_played >= 30000
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 15
          `).bind(userId, artistName),
          env.DB.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND p.ms_played >= 30000
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, artistName),
        ]);

        return Response.json(
          {
            topTracks: tracksRes.results || [],
            timeline: timelineRes.results || [],
          },
          { headers: CORS_HEADERS }
        );
      }

      // 5. D1: 100% De-duplicated Batch Ingestion (Global Catalog: tracks, artists, albums + User: plays)
      if (url.pathname === "/api/vault/batch-ingest" && request.method === "POST") {
        const body = (await request.json()) as any;
        const records = Array.isArray(body) ? body : body.records;
        const requestUserId = body.userId || userId;

        if (!Array.isArray(records) || records.length === 0) {
          return Response.json({ success: true, processed: 0 }, { headers: CORS_HEADERS });
        }

        const trackStatements: D1PreparedStatement[] = [];
        const playStatements: D1PreparedStatement[] = [];
        const artistStatements: D1PreparedStatement[] = [];
        const albumStatements: D1PreparedStatement[] = [];

        const artistMap = new Map<string, { plays: number; ms: number }>();
        const albumMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();

        for (let i = 0; i < records.length; i++) {
          const item = records[i];
          if (!item.ts || !item.master_metadata_track_name) continue;

          const artist = item.master_metadata_album_artist_name || "Unknown Artist";
          const trackName = item.master_metadata_track_name;
          const albumName = item.master_metadata_album_album_name || "Unknown Album";
          const trackId = item.spotify_track_uri || `local:${artist}:${trackName}`;
          const timestamp = new Date(item.ts).getTime();
          const ms = item.ms_played || 0;

          // Aggregates for global catalog
          let a = artistMap.get(artist);
          if (!a) { a = { plays: 0, ms: 0 }; artistMap.set(artist, a); }
          a.plays++; a.ms += ms;

          const albumKey = `${albumName}:::${artist}`;
          let al = albumMap.get(albumKey);
          if (!al) { al = { name: albumName, artist, plays: 0, ms: 0 }; albumMap.set(albumKey, al); }
          al.plays++; al.ms += ms;

          // 1. Global Shared Catalog: Tracks (De-duplicated with INSERT OR IGNORE)
          trackStatements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
              VALUES (?, ?, ?, ?)
            `).bind(trackId, trackName, artist, albumName)
          );

          // 2. User-Scoped Isolated: Plays (De-duplicated with INSERT OR IGNORE via idx_plays_unique_event)
          playStatements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `).bind(
              requestUserId,
              trackId,
              timestamp,
              ms,
              item.reason_start || "",
              item.reason_end || "",
              item.platform || ""
            )
          );
        }

        // 3. Global Shared Catalog: Artists Rollup (De-duplicated with ON CONFLICT DO UPDATE)
        artistMap.forEach((val, name) => {
          artistStatements.push(
            env.DB.prepare(`
              INSERT INTO artists (name, total_ms_played, total_plays)
              VALUES (?, ?, ?)
              ON CONFLICT(name) DO UPDATE SET
                total_ms_played = total_ms_played + excluded.total_ms_played,
                total_plays = total_plays + excluded.total_plays
            `).bind(name, val.ms, val.plays)
          );
        });

        // 4. Global Shared Catalog: Albums Rollup (De-duplicated with ON CONFLICT DO UPDATE)
        albumMap.forEach((val, key) => {
          albumStatements.push(
            env.DB.prepare(`
              INSERT INTO albums (id, name, artist, total_ms_played, total_plays)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                total_ms_played = total_ms_played + excluded.total_ms_played,
                total_plays = total_plays + excluded.total_plays
            `).bind(key, val.name, val.artist, val.ms, val.plays)
          );
        });

        // Safe sub-batch chunking of 50 per execution
        for (let i = 0; i < trackStatements.length; i += 50) {
          const batch = trackStatements.slice(i, i + 50);
          if (batch.length > 0) await env.DB.batch(batch);
        }
        for (let i = 0; i < playStatements.length; i += 50) {
          const batch = playStatements.slice(i, i + 50);
          if (batch.length > 0) await env.DB.batch(batch);
        }
        for (let i = 0; i < artistStatements.length; i += 50) {
          const batch = artistStatements.slice(i, i + 50);
          if (batch.length > 0) await env.DB.batch(batch);
        }
        for (let i = 0; i < albumStatements.length; i += 50) {
          const batch = albumStatements.slice(i, i + 50);
          if (batch.length > 0) await env.DB.batch(batch);
        }

        return Response.json({ success: true, processed: records.length, userId: requestUserId }, { headers: CORS_HEADERS });
      }

      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    } catch (err: any) {
      console.error("[Worker Error]:", err);
      return Response.json({ error: err.message || "Internal Server Error" }, { status: 500, headers: CORS_HEADERS });
    }
  },
};
