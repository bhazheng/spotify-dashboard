import { handleRestGet, handleRestPost, handleRestUpdate, handleRestDelete } from './rest';

export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  AUTH_SECRET?: string;
  D1_REST_SECRET?: string;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Id, X-Secret-Key, X-D1-Secret",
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
      // 1. D1-Secret-REST: RAW SQL Query & Batch Endpoint (/query, /api/query & /api/d1/query)
      if ((url.pathname === "/query" || url.pathname === "/api/query" || url.pathname === "/api/d1/query") && request.method === "POST") {
        const expectedSecret = env.D1_REST_SECRET || env.AUTH_SECRET;
        const providedSecret =
          request.headers.get("X-Secret-Key") ||
          request.headers.get("X-D1-Secret") ||
          request.headers.get("Authorization")?.replace("Bearer ", "");

        if (expectedSecret && providedSecret !== expectedSecret) {
          return Response.json({ error: "Unauthorized: Invalid D1 Secret Key" }, { status: 401, headers: CORS_HEADERS });
        }

        const body = (await request.json()) as any;
        const queryText = body.sql || body.query;

        // Single query execution
        if (queryText) {
          const params = Array.isArray(body.params) ? body.params : [];
          const stmt = env.DB.prepare(queryText).bind(...params);
          const result = await stmt.all();
          return Response.json(result, { headers: CORS_HEADERS });
        }

        // Batch queries execution
        if (Array.isArray(body.batch)) {
          const CHUNK = 400; // Calibrated to 80% Cloudflare limit (~64KB per batch)
          const allResults: any[] = [];

          for (let i = 0; i < body.batch.length; i += CHUNK) {
            const chunk = body.batch.slice(i, i + CHUNK);
            const statements = chunk.map((item: any) => {
              const params = Array.isArray(item.params) ? item.params : [];
              return env.DB.prepare(item.sql || item.query).bind(...params);
            });
            const subResults = await env.DB.batch(statements);
            allResults.push(...subResults);
          }

          return Response.json({ success: true, result: allResults }, { headers: CORS_HEADERS });
        }

        return Response.json({ error: "Invalid payload. Provide 'query'/'sql' + 'params', or 'batch' array." }, { status: 400, headers: CORS_HEADERS });
      }

      // 2. D1-Secret-REST: Dynamic CRUD Table Endpoints (/rest/:table & /rest/:table/:id)
      if (url.pathname.startsWith("/rest/")) {
        const expectedSecret = env.D1_REST_SECRET || env.AUTH_SECRET;
        const providedSecret =
          request.headers.get("X-Secret-Key") ||
          request.headers.get("X-D1-Secret") ||
          request.headers.get("Authorization")?.replace("Bearer ", "");

        if (expectedSecret && providedSecret !== expectedSecret) {
          return Response.json({ error: "Unauthorized: Invalid D1 Secret Key" }, { status: 401, headers: CORS_HEADERS });
        }

        const pathParts = url.pathname.replace("/rest/", "").split("/").filter(Boolean);
        const tableName = pathParts[0];
        const recordId = pathParts[1] ? decodeURIComponent(pathParts[1]) : undefined;

        if (!tableName) {
          return Response.json({ error: "Table name is required: /rest/:table" }, { status: 400, headers: CORS_HEADERS });
        }

        if (request.method === "GET") {
          return handleRestGet(env.DB, url, tableName, recordId);
        }

        if (request.method === "POST") {
          const data = await request.json();
          return handleRestPost(env.DB, tableName, data);
        }

        if (request.method === "PUT" || request.method === "PATCH") {
          if (!recordId) {
            return Response.json({ error: "Record ID is required for update: /rest/:table/:id" }, { status: 400, headers: CORS_HEADERS });
          }
          const data = await request.json();
          return handleRestUpdate(env.DB, tableName, recordId, data);
        }

        if (request.method === "DELETE") {
          if (!recordId) {
            return Response.json({ error: "Record ID is required for delete: /rest/:table/:id" }, { status: 400, headers: CORS_HEADERS });
          }
          return handleRestDelete(env.DB, tableName, recordId);
        }
      }

      // Extract verified User ID
      const userId = request.headers.get("X-User-Id") || url.searchParams.get("userId") || "default-user";

      // 1. Health check
      if (url.pathname === "/api/health") {
        return Response.json({ status: "ok", edge: "Cloudflare Workers + D1 + R2 Multi-Tenant Active", d1Rest: true }, { headers: CORS_HEADERS });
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

      // 2.5. Cache-First Tier: Cloudflare Edge Cache for Vault GET APIs
      const isGetVaultApi = request.method === "GET" && (
        url.pathname === "/api/vault/stats" ||
        url.pathname === "/api/vault/top-artists" ||
        url.pathname === "/api/vault/top-tracks" ||
        url.pathname === "/api/vault/plays" ||
        url.pathname === "/api/vault/track" ||
        url.pathname === "/api/vault/album" ||
        url.pathname === "/api/vault/artist" ||
        url.pathname === "/api/vault/artists" ||
        url.pathname === "/api/vault/albums"
      );

      const cfCache = typeof caches !== "undefined" && (caches as any).default ? (caches as any).default : null;
      if (isGetVaultApi && cfCache) {
        try {
          const cached = await cfCache.match(request);
          if (cached) {
            return cached;
          }
        } catch {}
      }

      // Helper to return cached JSON response
      const jsonResponseWithCache = async (data: any, ttlSec = 1800) => {
        const headers = new Headers(CORS_HEADERS);
        headers.set("Content-Type", "application/json");
        headers.set("Cache-Control", `public, max-age=${ttlSec}, s-maxage=${ttlSec}, stale-while-revalidate=86400`);
        headers.set("ETag", `W/"d1-vault-${Date.now()}"`);

        const res = new Response(JSON.stringify(data), { headers, status: 200 });
        if (isGetVaultApi && cfCache) {
          try {
            await cfCache.put(request, res.clone());
          } catch {}
        }
        return res;
      };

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
            WHERE user_id = ? AND timestamp BETWEEN ? AND ? AND ms_played >= 10000
          `).bind(userId, start, end),
          env.DB.prepare(`
            SELECT 
              t.artist as name,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms,
              a.image_url as imageUrl
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            LEFT JOIN artists a ON t.artist = a.name
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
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
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `).bind(userId, start, end),
        ]);

        const totals: any = totalsRes.results?.[0] || {};

        return jsonResponseWithCache(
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
          1800
        );
      }

      // 3.1. D1: Dedicated Top Artists API (GET /api/vault/top-artists)
      if (url.pathname === "/api/vault/top-artists" && request.method === "GET") {
        const start = parseInt(url.searchParams.get("start") || "0", 10);
        const end = parseInt(url.searchParams.get("end") || String(Date.now()), 10);
        const sortBy = url.searchParams.get("sortBy") || "ms";
        const limit = Math.min(100, parseInt(url.searchParams.get("limit") || "50", 10));
        const orderCol = sortBy === "plays" ? "plays" : "ms";

        const topArtistsRes = await env.DB.prepare(`
          SELECT
            t.artist as name,
            COUNT(p.track_uri) as plays,
            SUM(p.ms_played) as ms,
            a.image_url as imageUrl
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          LEFT JOIN artists a ON t.artist = a.name
          WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
          GROUP BY t.artist
          ORDER BY ${orderCol} DESC
          LIMIT ?
        `).bind(userId, start, end, limit).all();

        return jsonResponseWithCache(topArtistsRes.results || [], 1800);
      }

      // 3.2. D1: Dedicated Top Tracks API (GET /api/vault/top-tracks)
      if (url.pathname === "/api/vault/top-tracks" && request.method === "GET") {
        const start = parseInt(url.searchParams.get("start") || "0", 10);
        const end = parseInt(url.searchParams.get("end") || String(Date.now()), 10);
        const sortBy = url.searchParams.get("sortBy") || "ms";
        const limit = Math.min(100, parseInt(url.searchParams.get("limit") || "50", 10));
        const orderCol = sortBy === "plays" ? "plays" : "ms";

        const topTracksRes = await env.DB.prepare(`
          SELECT
            t.name as name,
            t.artist as artist,
            t.id as uri,
            t.album_image_url as albumImageUrl,
            t.audio_preview_url as audioPreviewUrl,
            COUNT(p.track_uri) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
          GROUP BY t.id
          ORDER BY ${orderCol} DESC
          LIMIT ?
        `).bind(userId, start, end, limit).all();

        return jsonResponseWithCache(topTracksRes.results || [], 1800);
      }

      // 3.5. D1: Raw Play History (GET /api/vault/plays)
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

        return jsonResponseWithCache(res.results || [], 1800);
      }

      // 4. D1: User-Scoped Track Deep Dive (GET /api/vault/track - ID Point Lookup)
      if (url.pathname === "/api/vault/track" && request.method === "GET") {
        const id = url.searchParams.get("id") || url.searchParams.get("uri");
        const trackName = url.searchParams.get("trackName") || "";
        const artistName = url.searchParams.get("artistName") || "";
        const canonicalTrackId = id || `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;

        const [trackInfoRes, timelineRes, totalsRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
            FROM tracks
            WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
            LIMIT 1
          `).bind(canonicalTrackId, trackName, artistName),
          env.DB.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, canonicalTrackId, trackName, artistName),
          env.DB.prepare(`
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed,
              SUM(CASE WHEN LOWER(p.reason_end) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(p.reason_end) != 'trackdone') THEN 1 ELSE 0 END) as skips,
              SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          `).bind(userId, canonicalTrackId, trackName, artistName),
        ]);

        const trackInfo: any = trackInfoRes.results?.[0] || { name: trackName, artist: artistName };
        const totals: any = totalsRes.results?.[0] || {};
        const totalP = totals.totalPlays || 0;
        const skipP = totals.skips || 0;
        const compP = totals.completions || 0;

        return jsonResponseWithCache(
          {
            name: trackInfo.name || trackName,
            artist: trackInfo.artist || artistName,
            albumName: trackInfo.albumName || "Unknown Album",
            albumImageUrl: trackInfo.albumImageUrl,
            audioPreviewUrl: trackInfo.audioPreviewUrl,
            spotifyUri: trackInfo.spotifyUri || canonicalTrackId,
            totalPlays: totalP,
            totalMs: totals.totalMs || 0,
            firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
            lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
            skips: skipP,
            completions: compP,
            skipRate: totalP > 0 ? Math.round((skipP / totalP) * 100) : 0,
            completionRate: totalP > 0 ? Math.round((compP / totalP) * 100) : 0,
            progressionTimeline: (timelineRes.results || []).map((row: any) => ({
              month: row.ym,
              plays: row.plays,
              hours: Number((row.ms / 3600000).toFixed(1)),
            })),
          },
          1800
        );
      }

      // 5. D1: User-Scoped Album Deep Dive (GET /api/vault/album - ID Point Lookup)
      if (url.pathname === "/api/vault/album" && request.method === "GET") {
        const id = url.searchParams.get("id");
        const albumName = url.searchParams.get("albumName") || "";
        const artistName = url.searchParams.get("artistName") || "";
        const canonicalAlbumId = id || `${albumName}:::${artistName}`;

        const [albumInfoRes, tracklistRes, timelineRes, totalsRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
            FROM albums
            WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
            LIMIT 1
          `).bind(canonicalAlbumId, albumName, artistName),
          env.DB.prepare(`
            SELECT 
              t.name,
              t.id as spotifyUri,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY t.id
            ORDER BY plays DESC
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName, artistName),
          env.DB.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName, artistName),
          env.DB.prepare(`
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName, artistName),
        ]);

        const albumInfo: any = albumInfoRes.results?.[0] || { name: albumName || canonicalAlbumId.split(":::")[0], artist: artistName };
        const totals: any = totalsRes.results?.[0] || {};

        return jsonResponseWithCache(
          {
            id: canonicalAlbumId,
            name: albumInfo.name || albumName,
            artist: albumInfo.artist || artistName,
            imageUrl: albumInfo.imageUrl,
            releaseDate: albumInfo.releaseDate || "Unknown",
            totalPlays: totals.totalPlays || 0,
            totalMs: totals.totalMs || 0,
            firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
            lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
            tracklist: tracklistRes.results || [],
            monthlyProgression: (timelineRes.results || []).map((row: any) => ({
              month: row.ym,
              plays: row.plays,
              hours: Number((row.ms / 3600000).toFixed(1)),
            })),
          },
          1800
        );
      }

      // 6. D1: Master Catalog Tracks (GET & PUT /api/vault/tracks)
      if (url.pathname === "/api/vault/tracks" && request.method === "GET") {
        const query = url.searchParams.get("q") || "";
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        let res;
        if (query) {
          res = await env.DB.prepare(`SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
        } else {
          res = await env.DB.prepare(`SELECT * FROM tracks LIMIT ?`).bind(limit).all();
        }
        return jsonResponseWithCache(res.results || [], 1800);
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

      // 7. D1: Master Catalog Artists (GET /api/vault/artists)
      if (url.pathname === "/api/vault/artists" && request.method === "GET") {
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        const res = await env.DB.prepare(`SELECT * FROM artists ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
        return jsonResponseWithCache(res.results || [], 1800);
      }

      // 8. D1: Master Catalog Albums (GET, POST, PUT /api/vault/albums)
      if (url.pathname === "/api/vault/albums" && request.method === "GET") {
        const query = url.searchParams.get("q") || "";
        const limit = parseInt(url.searchParams.get("limit") || "50", 10);
        let res;
        if (query) {
          res = await env.DB.prepare(`SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
        } else {
          res = await env.DB.prepare(`SELECT * FROM albums ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
        }
        return jsonResponseWithCache(res.results || [], 1800);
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

      // 9. D1: User-Scoped Artist Deep Dive (GET /api/vault/artist)
      if ((url.pathname === "/api/vault/artist" || url.pathname.startsWith("/api/vault/artist/")) && request.method === "GET") {
        const queryArtist = url.searchParams.get("artistName") || url.searchParams.get("name");
        const pathArtist = url.pathname.startsWith("/api/vault/artist/") ? decodeURIComponent(url.pathname.replace("/api/vault/artist/", "")) : "";
        const artistName = (queryArtist || pathArtist || "").trim();

        if (!artistName) {
          return Response.json({ error: "Missing artist name" }, { status: 400, headers: CORS_HEADERS });
        }
        
        const [artistInfoRes, tracksRes, albumsRes, timelineRes, totalsRes] = await env.DB.batch([
          env.DB.prepare(`
            SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
            FROM artists
            WHERE LOWER(name) = LOWER(?)
            LIMIT 1
          `).bind(artistName),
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
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 20
          `).bind(userId, artistName),
          env.DB.prepare(`
            SELECT 
              t.album_name as name,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND t.album_name IS NOT NULL
            GROUP BY t.album_name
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
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, artistName),
          env.DB.prepare(`
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          `).bind(userId, artistName),
        ]);

        const artistInfo: any = artistInfoRes.results?.[0] || { name: artistName };
        const totals: any = totalsRes.results?.[0] || {};

        return jsonResponseWithCache(
          {
            name: artistInfo.name || artistName,
            imageUrl: artistInfo.imageUrl,
            genres: artistInfo.genres ? (typeof artistInfo.genres === "string" ? artistInfo.genres.split(",") : artistInfo.genres) : [],
            spotifyUri: artistInfo.spotifyUri,
            totalPlays: totals.totalPlays || 0,
            totalMs: totals.totalMs || 0,
            topTracks: tracksRes.results || [],
            topAlbums: albumsRes.results || [],
            timeline: timelineRes.results || [],
          },
          1800
        );
      }

      // 10. D1: Server-Side Preprocessing, Sanitization, and De-duplicated Batch Ingestion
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
          let spotifyId: string | null = null;
          if (trackId && typeof trackId === "string" && trackId.startsWith("spotify:track:")) {
            spotifyId = trackId.replace("spotify:track:", "");
          } else {
            trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
          }

          cleanedCount++;

          // Aggregates for global catalog
          let a = artistMap.get(artistName);
          if (!a) { a = { plays: 0, ms: 0 }; artistMap.set(artistName, a); }
          a.plays++; a.ms += msPlayed;

          const albumKey = `${albumName}:::${artistName}`;
          let al = albumMap.get(albumKey);
          if (!al) { al = { name: albumName, artist: artistName, plays: 0, ms: 0 }; albumMap.set(albumKey, al); }
          al.plays++; al.ms += msPlayed;

          // 1. Global Shared Catalog: Tracks (De-duplicated with INSERT OR IGNORE, populated with 22-char ID, spotify_id, and spotify_uri)
          trackStatements.push(
            env.DB.prepare(`
              INSERT OR IGNORE INTO tracks (id, spotify_id, spotify_uri, name, artist, album_name)
              VALUES (?, ?, ?, ?, ?, ?)
            `).bind(trackId, spotifyId, spotifyId ? `spotify:track:${spotifyId}` : null, trackName, artistName, albumName)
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

        // Execute batches in strict relational dependency order with cooperative queue yielding:
        // 1. Artists (Parents) -> 2. Albums (Children of Artists) -> 3. Tracks (Children of Albums/Artists) -> 4. Plays (Children of Tracks)
        const batchLimit = 50;
        const yieldTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

        const queueBatches = async (statements: any[]) => {
          for (let i = 0; i < statements.length; i += batchLimit) {
            const sub = statements.slice(i, i + batchLimit);
            if (sub.length > 0) {
              await env.DB.batch(sub);
              await yieldTurn();
            }
          }
        };

        await queueBatches(artistStatements);
        await queueBatches(albumStatements);
        await queueBatches(trackStatements);
        await queueBatches(playStatements);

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
