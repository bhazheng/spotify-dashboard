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
      // Extract verified User ID
      const userId = request.headers.get("X-User-Id") || url.searchParams.get("userId") || "default-user";

      // 1. Health check
      if (url.pathname === "/api/health") {
        return Response.json({ status: "ok", edge: "Cloudflare Workers + D1 + R2 Multi-Tenant Active" }, { headers: CORS_HEADERS });
      }

      // 2. R2: User-Partitioned Backup & Storage of Raw ZIP files
      if (url.pathname === "/api/vault/backup-zip" && (request.method === "PUT" || request.method === "POST")) {
        const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
        const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
        const body = await request.arrayBuffer();

        await env.BUCKET.put(latestKey, body, {
          httpMetadata: { contentType: "application/zip" },
          customMetadata: { userId, sizeBytes: String(body.byteLength), uploadedAt: new Date().toISOString() },
        });

        return Response.json({ success: true, key: latestKey, archiveKey, sizeBytes: body.byteLength, userId }, { headers: CORS_HEADERS });
      }

      // Handle Saving ML Model to R2 per user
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
        const sortBy = url.searchParams.get("sortBy") || "ms";
        const orderCol = sortBy === "plays" ? "plays" : "ms";

        const [totalsRes, topArtistsRes, topTracksRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT 
              COUNT(*) as totalPlays,
              SUM(ms_played) as totalMsPlayed,
              MIN(timestamp) as minDate,
              MAX(timestamp) as maxDate
            FROM plays 
            WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 10000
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
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
            GROUP BY t.artist
            ORDER BY ${orderCol} DESC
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
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ${orderCol} DESC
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

      // 3.5. D1: Raw Play History (GET /api/vault/plays) - Chunked Paged Batches with Offset
      if (url.pathname === "/api/vault/plays" && request.method === "GET") {
        const start = parseInt(url.searchParams.get("start") || "0", 10);
        const end = parseInt(url.searchParams.get("end") || String(Date.now()), 10);
        const limit = Math.min(25000, parseInt(url.searchParams.get("limit") || "10000", 10));
        const offset = parseInt(url.searchParams.get("offset") || "0", 10);

        const res = await env.DB.prepare(`
          SELECT 
            p.timestamp as ts,
            p.ms_played,
            t.name as master_metadata_track_name,
            t.artist as master_metadata_album_artist_name,
            t.album_name as master_metadata_album_album_name,
            t.album_image_url,
            p.reason_start,
            p.reason_end,
            p.platform,
            t.id as spotify_track_uri
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ?
          ORDER BY p.timestamp ASC
          LIMIT ? OFFSET ?
        `).bind(userId, start, end, limit, offset).all();

        return Response.json(res.results || [], { headers: CORS_HEADERS });
      }

      // 4. D1: Master Catalog Tracks (GET & PUT /api/vault/tracks)
      if (url.pathname === "/api/vault/tracks" && request.method === "GET") {
        const query = url.searchParams.get("q") || "";
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        let res;
        if (query) {
          res = await env.DB.prepare(`SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
        } else {
          res = await env.DB.prepare(`SELECT * FROM tracks LIMIT ?`).bind(limit).all();
        }
        return Response.json(res.results || [], { headers: CORS_HEADERS });
      }

      if (url.pathname.startsWith("/api/vault/tracks/") && request.method === "PUT") {
        const id = decodeURIComponent(url.pathname.split("/").pop() || "");
        const body = await request.json() as any;
        await env.DB.prepare(`
          UPDATE tracks SET 
            album_image_url = COALESCE(?, album_image_url),
            audio_preview_url = COALESCE(?, audio_preview_url),
            genres = COALESCE(?, genres),
            needs_enrichment = COALESCE(?, needs_enrichment),
            last_enriched_at = ?
          WHERE id = ?
        `).bind(
          body.album_image_url || null,
          body.audio_preview_url || null,
          body.genres || null,
          body.needs_enrichment !== undefined ? body.needs_enrichment : null,
          Date.now(),
          id
        ).run();
        return Response.json({ success: true, id }, { headers: CORS_HEADERS });
      }

      // 5. D1: Master Catalog Artists (GET /api/vault/artists)
      if (url.pathname === "/api/vault/artists" && request.method === "GET") {
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        const res = await env.DB.prepare(`SELECT * FROM artists ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
        return Response.json(res.results || [], { headers: CORS_HEADERS });
      }

      // 6. D1: Master Catalog Albums (GET, POST, PUT /api/vault/albums)
      if (url.pathname === "/api/vault/albums" && request.method === "GET") {
        const query = url.searchParams.get("q") || "";
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        let res;
        if (query) {
          res = await env.DB.prepare(`SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
        } else {
          res = await env.DB.prepare(`SELECT * FROM albums ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
        }
        return Response.json(res.results || [], { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/vault/albums" && request.method === "POST") {
        const body = await request.json() as any;
        const albumId = `${body.name}:::${body.artist}`;
        await env.DB.prepare(`
          INSERT INTO albums (id, name, artist, image_url, release_date)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            image_url = COALESCE(excluded.image_url, albums.image_url),
            release_date = COALESCE(excluded.release_date, albums.release_date)
        `).bind(albumId, body.name, body.artist, body.image_url || null, body.release_date || null).run();
        return Response.json({ success: true, id: albumId }, { headers: CORS_HEADERS, status: 201 });
      }

      if (url.pathname.startsWith("/api/vault/albums/") && request.method === "GET") {
        const id = decodeURIComponent(url.pathname.split("/").pop() || "");
        const res = await env.DB.prepare(`SELECT * FROM albums WHERE id = ?`).bind(id).first();
        if (!res) return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
        return Response.json(res, { headers: CORS_HEADERS });
      }

      if (url.pathname.startsWith("/api/vault/albums/") && request.method === "PUT") {
        const id = decodeURIComponent(url.pathname.split("/").pop() || "");
        const body = await request.json() as any;
        await env.DB.prepare(`
          UPDATE albums SET
            image_url = COALESCE(?, image_url),
            release_date = COALESCE(?, release_date)
          WHERE id = ?
        `).bind(body.image_url || null, body.release_date || null, id).run();
        return Response.json({ success: true, id }, { headers: CORS_HEADERS });
      }

      // 7. D1: User-Scoped Artist Deep Dive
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
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 20
          `).bind(userId, artistName),
          env.DB.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND p.ms_played >= 10000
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

      // 8. D1: Server-Side Preprocessing, Sanitization, and De-duplicated Batch Ingestion
      if (url.pathname === "/api/vault/batch-ingest" && request.method === "POST") {
        const body = (await request.json()) as any;
        const rawRecords = Array.isArray(body) ? body : body.records;
        const requestUserId = body.userId || userId;

        if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
          return Response.json({ success: true, processed: 0 }, { headers: CORS_HEADERS });
        }

        const trackStatements: D1PreparedStatement[] = [];
        const playStatements: D1PreparedStatement[] = [];
        const artistStatements: D1PreparedStatement[] = [];
        const albumStatements: D1PreparedStatement[] = [];

        const artistMap = new Map<string, { plays: number; ms: number }>();
        const albumMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
        let cleanedCount = 0;

        for (let i = 0; i < rawRecords.length; i++) {
          const item = rawRecords[i];
          if (!item || !item.ts) continue;

          // Server-Side Sanitization & Validation
          const trackName = (item.master_metadata_track_name || item.trackName || "").trim();
          const artistName = (item.master_metadata_album_artist_name || item.artistName || "").trim();
          const albumName = (item.master_metadata_album_album_name || "").trim() || "Unknown Album";
          const msPlayed = typeof item.ms_played === "number" ? Math.max(0, item.ms_played) : (typeof item.msPlayed === "number" ? Math.max(0, item.msPlayed) : 0);

          if (!trackName || !artistName) continue;

          const dateObj = new Date(item.ts);
          const timestamp = dateObj.getTime();
          if (isNaN(timestamp)) continue;

          let trackId = item.spotify_track_uri || item.spotifyTrackUri || "";
          if (!trackId || typeof trackId !== "string" || !trackId.startsWith("spotify:track:")) {
            trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
          }

          cleanedCount++;

          // Aggregates for global catalog
          let a = artistMap.get(artistName);
          if (!a) { a = { plays: 0, ms: 0 }; artistMap.set(artistName, a); }
          a.plays++; a.ms += msPlayed;

          const albumKey = `${albumName}:::${artistName}`;
          let al = albumMap.get(albumKey);
          if (!al) { al = { name: albumName, artist, plays: 0, ms: 0 }; albumMap.set(albumKey, al); }
          al.plays++; al.ms += msPlayed;

          // 1. Global Shared Catalog: Tracks (De-duplicated with INSERT OR IGNORE)
          trackStatements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
              VALUES (?, ?, ?, ?)
            `).bind(trackId, trackName, artistName, albumName)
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
              msPlayed,
              String(item.reason_start || ""),
              String(item.reason_end || ""),
              String(item.platform || "")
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

        const batchLimit = 50;
        const tasks: Promise<any>[] = [];

        const queueBatches = (statements: any[]) => {
          for (let i = 0; i < statements.length; i += batchLimit) {
            const sub = statements.slice(i, i + batchLimit);
            if (sub.length > 0) {
              tasks.push(env.DB.batch(sub));
            }
          }
        };

        queueBatches(trackStatements);
        queueBatches(artistStatements);
        queueBatches(albumStatements);
        queueBatches(playStatements);

        // Execute all batches concurrently in Miniflare
        await Promise.all(tasks);

        // Cloudflare D1 Best Practice: Optimize query planner stats after bulk insert
        try {
          await env.DB.prepare("PRAGMA optimize;").run();
        } catch (err) {
          console.warn("[Worker] PRAGMA optimize warning:", err);
        }

        return Response.json({ success: true, processed: cleanedCount, rawReceived: rawRecords.length, userId: requestUserId }, { headers: CORS_HEADERS });
      }

      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    } catch (err: any) {
      console.error("[Worker Error]:", err);
      // Clean SQL missing table errors for frontend visibility
      if (err.message?.includes("no such table")) {
         return Response.json({ error: "Database not initialized. Please run 'pnpm run init:d1' in your terminal first." }, { status: 400, headers: CORS_HEADERS });
      }
      return Response.json({ error: err.message || "Internal Server Error" }, { status: 500, headers: CORS_HEADERS });
    }
  },
};
