import { Hono } from "hono";
import { HonoEnv } from "../types";
import { jsonResponseWithCache, edgeCacheMatch } from "../middleware/cache";

export const vaultRouter = new Hono<HonoEnv>();

// Apply edge cache match to GET endpoints
vaultRouter.use("/api/vault/*", edgeCacheMatch);

// 1. R2: User-Partitioned Backup & Storage of Raw ZIP files
vaultRouter.all("/api/vault/backup-zip", async (c) => {
  const method = c.req.method;
  if (method !== "PUT" && method !== "POST") return c.text("Method Not Allowed", 405);
  const userId = c.get("userId");
  const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
  const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
  const body = await c.req.arrayBuffer();

  await c.env.BUCKET.put(latestKey, body, {
    httpMetadata: { contentType: "application/zip" },
    customMetadata: { userId, sizeBytes: String(body.byteLength), uploadedAt: new Date().toISOString() },
  });

  return c.json({ success: true, key: latestKey, archiveKey, sizeBytes: body.byteLength, userId });
});

// 2. R2: ML Model Storage
vaultRouter.all("/api/vault/model/:modelName", async (c) => {
  const method = c.req.method;
  const userId = c.get("userId");
  const modelName = decodeURIComponent(c.req.param("modelName") || "unknown-model");
  const key = `models/${userId}/${modelName}.json`;

  if (method === "PUT" || method === "POST") {
    const body = await c.req.arrayBuffer();
    await c.env.BUCKET.put(key, body, {
      httpMetadata: { contentType: "application/octet-stream" },
      customMetadata: { userId, modelName, updatedAt: new Date().toISOString() },
    });
    return c.json({ success: true, key, sizeBytes: body.byteLength });
  }

  if (method === "GET") {
    const object = await c.env.BUCKET.get(key);
    if (!object) {
      return c.text("Model Not Found", 404);
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    return new Response(object.body, { headers });
  }

  return c.text("Method Not Allowed", 405);
});

// 3. D1: User-Scoped Aggregated Stats & Time Range Query
vaultRouter.get("/api/vault/stats", async (c) => {
  try {
    const userId = c.get("userId");
    const start = parseInt(c.req.query("start") || "0", 10);
    const end = parseInt(c.req.query("end") || String(Date.now()), 10);
    const sortBy = c.req.query("sortBy") || "ms";
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    const [totalsRes, topArtistsRes, topTracksRes] = await c.env.DB.batch([
      c.env.DB.prepare(`
        SELECT 
          COUNT(*) as totalPlays,
          SUM(ms_played) as totalMsPlayed,
          MIN(timestamp) as minDate,
          MAX(timestamp) as maxDate
        FROM plays 
        WHERE user_id = ? AND timestamp BETWEEN ? AND ? AND ms_played >= 10000
      `).bind(userId, start, end),
      c.env.DB.prepare(`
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
      c.env.DB.prepare(`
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
      c,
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
  } catch (err: any) {
    console.warn("[worker /api/vault/stats] table uninitialized or query error:", err?.message || err);
    return c.json(
      {
        totalPlays: 0,
        totalMsPlayed: 0,
        firstPlayDate: "Unknown",
        lastPlayDate: "Unknown",
        topArtists: [],
        topTracks: [],
        userId: c.get("userId"),
        storageTarget: "cloudflare-d1-r2",
      },
      200
    );
  }
});

// 4. D1: Dedicated Top Artists API
vaultRouter.get("/api/vault/top-artists", async (c) => {
  const userId = c.get("userId");
  const start = parseInt(c.req.query("start") || "0", 10);
  const end = parseInt(c.req.query("end") || String(Date.now()), 10);
  const sortBy = c.req.query("sortBy") || "ms";
  const limit = Math.min(100, parseInt(c.req.query("limit") || "50", 10));
  const orderCol = sortBy === "plays" ? "plays" : "ms";

  try {
    const topArtistsRes = await c.env.DB.prepare(`
      SELECT
        t.artist as name,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms,
        a.image_url as imageUrl
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      LEFT JOIN artists a ON t.artist = a.name
      WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
      GROUP BY t.artist
      ORDER BY ${orderCol} DESC
      LIMIT ?
    `).bind(userId, start, end, limit).all();

    return jsonResponseWithCache(c, topArtistsRes.results || [], 1800);
  } catch (err: any) {
    console.warn("[worker /api/vault/top-artists] table uninitialized or query error:", err?.message || err);
    return c.json([], 200);
  }
});

// 5. D1: Dedicated Top Tracks API
vaultRouter.get("/api/vault/top-tracks", async (c) => {
  const userId = c.get("userId");
  const start = parseInt(c.req.query("start") || "0", 10);
  const end = parseInt(c.req.query("end") || String(Date.now()), 10);
  const sortBy = c.req.query("sortBy") || "ms";
  const limit = Math.min(100, parseInt(c.req.query("limit") || "50", 10));
  const orderCol = sortBy === "plays" ? "plays" : "ms";

  try {
    const topTracksRes = await c.env.DB.prepare(`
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
      WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
      GROUP BY t.id
      ORDER BY ${orderCol} DESC
      LIMIT ?
    `).bind(userId, start, end, limit).all();

    return jsonResponseWithCache(c, topTracksRes.results || [], 1800);
  } catch (err: any) {
    console.warn("[worker /api/vault/top-tracks] table uninitialized or query error:", err?.message || err);
    return c.json([], 200);
  }
});

// 6. D1: Raw Play History
vaultRouter.get("/api/vault/plays", async (c) => {
  const userId = c.get("userId");
  const start = parseInt(c.req.query("start") || "0", 10);
  const end = parseInt(c.req.query("end") || String(Date.now()), 10);
  const limit = Math.min(25000, parseInt(c.req.query("limit") || "10000", 10));
  const offset = parseInt(c.req.query("offset") || "0", 10);

  const res = await c.env.DB.prepare(`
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

  return jsonResponseWithCache(c, res.results || [], 1800);
});

// 7. D1: Track Deep Dive
const handleTrackDive = async (c: any) => {
  const userId = c.get("userId");
  const id = c.req.query("id") || c.req.query("uri");
  const trackName = c.req.query("trackName") || "";
  const artistName = c.req.query("artistName") || "";
  const canonicalTrackId = id || `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;

  const [trackInfoRes, timelineRes, totalsRes] = await c.env.DB.batch([
    c.env.DB.prepare(`
      SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
      FROM tracks
      WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
      LIMIT 1
    `).bind(canonicalTrackId, trackName, artistName),
    c.env.DB.prepare(`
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
    c.env.DB.prepare(`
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
    c,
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
};

vaultRouter.get("/api/vault/track", handleTrackDive);
vaultRouter.get("/api/vault/track-dive", handleTrackDive);
vaultRouter.get("/vault/track", handleTrackDive);
vaultRouter.get("/vault/track-dive", handleTrackDive);

// 8. D1: Album Deep Dive
const handleAlbumDive = async (c: any) => {
  const userId = c.get("userId");
  const id = c.req.query("id");
  const albumName = c.req.query("albumName") || "";
  const artistName = c.req.query("artistName") || "";
  const canonicalAlbumId = id || `${albumName}:::${artistName}`;

  const [albumInfoRes, tracklistRes, timelineRes, totalsRes] = await c.env.DB.batch([
    c.env.DB.prepare(`
      SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
      FROM albums
      WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
      LIMIT 1
    `).bind(canonicalAlbumId, albumName, artistName),
    c.env.DB.prepare(`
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
    `).bind(userId, albumName, albumName, artistName),
    c.env.DB.prepare(`
      SELECT 
        strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
        COUNT(p.id) as plays,
        SUM(p.ms_played) as ms
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
      GROUP BY ym
      ORDER BY ym ASC
    `).bind(userId, albumName, albumName, artistName),
    c.env.DB.prepare(`
      SELECT 
        COUNT(p.id) as totalPlays,
        SUM(p.ms_played) as totalMs,
        MIN(p.timestamp) as firstPlayed,
        MAX(p.timestamp) as lastPlayed
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
    `).bind(userId, albumName, albumName, artistName),
  ]);

  const albumInfo: any = albumInfoRes.results?.[0] || { name: albumName, artist: artistName };
  const totals: any = totalsRes.results?.[0] || {};

  return jsonResponseWithCache(
    c,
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
};

vaultRouter.get("/api/vault/album", handleAlbumDive);
vaultRouter.get("/api/vault/album-dive", handleAlbumDive);
vaultRouter.get("/vault/album", handleAlbumDive);
vaultRouter.get("/vault/album-dive", handleAlbumDive);

// 9. D1: Master Catalog Tracks
vaultRouter.get("/api/vault/tracks", async (c) => {
  const query = c.req.query("q") || "";
  const limit = parseInt(c.req.query("limit") || "50", 10);
  let res;
  if (query) {
    res = await c.env.DB.prepare(`SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
  } else {
    res = await c.env.DB.prepare(`SELECT * FROM tracks LIMIT ?`).bind(limit).all();
  }
  return jsonResponseWithCache(c, res.results || [], 1800);
});

vaultRouter.put("/api/vault/tracks/:id", async (c) => {
  const id = decodeURIComponent(c.req.param("id") || "");
  const body = (await c.req.json().catch(() => ({}))) as any;
  await c.env.DB.prepare(`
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
  return c.json({ success: true, id });
});

// 10. D1: Master Catalog Artists
vaultRouter.get("/api/vault/artists", async (c) => {
  const limit = parseInt(c.req.query("limit") || "50", 10);
  const res = await c.env.DB.prepare(`SELECT * FROM artists ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
  return jsonResponseWithCache(c, res.results || [], 1800);
});

// 11. D1: Master Catalog Albums
vaultRouter.get("/api/vault/albums", async (c) => {
  const query = c.req.query("q") || "";
  const limit = parseInt(c.req.query("limit") || "50", 10);
  let res;
  if (query) {
    res = await c.env.DB.prepare(`SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?`).bind(`%${query}%`, `%${query}%`, limit).all();
  } else {
    res = await c.env.DB.prepare(`SELECT * FROM albums ORDER BY total_plays DESC LIMIT ?`).bind(limit).all();
  }
  return jsonResponseWithCache(c, res.results || [], 1800);
});

vaultRouter.post("/api/vault/albums", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as any;
  const albumId = `${body.name}:::${body.artist}`;
  await c.env.DB.prepare(`
    INSERT INTO albums (id, name, artist, image_url, release_date)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      image_url = COALESCE(excluded.image_url, albums.image_url),
      release_date = COALESCE(excluded.release_date, albums.release_date)
  `).bind(albumId, body.name, body.artist, body.image_url || null, body.release_date || null).run();
  return c.json({ success: true, id: albumId }, 201);
});

vaultRouter.get("/api/vault/albums/:id", async (c) => {
  const id = decodeURIComponent(c.req.param("id") || "");
  const res = await c.env.DB.prepare(`SELECT * FROM albums WHERE id = ?`).bind(id).first();
  if (!res) return c.text("Not Found", 404);
  return c.json(res);
});

vaultRouter.put("/api/vault/albums/:id", async (c) => {
  const id = decodeURIComponent(c.req.param("id") || "");
  const body = (await c.req.json().catch(() => ({}))) as any;
  await c.env.DB.prepare(`
    UPDATE albums SET
      image_url = COALESCE(?, image_url),
      release_date = COALESCE(?, release_date)
    WHERE id = ?
  `).bind(body.image_url || null, body.release_date || null, id).run();
  return c.json({ success: true, id });
});

// 12. D1: Artist Deep Dive
const handleArtistDive = async (c: any) => {
  const userId = c.get("userId");
  const queryArtist = c.req.query("artistName") || c.req.query("name");
  const paramArtist = c.req.param("name") ? decodeURIComponent(c.req.param("name")) : "";
  const artistName = (queryArtist || paramArtist || "").trim();

  if (!artistName) {
    return c.json({ error: "Missing artist name" }, 400);
  }

  const [artistInfoRes, tracksRes, albumsRes, timelineRes, totalsRes] = await c.env.DB.batch([
    c.env.DB.prepare(`
      SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
      FROM artists
      WHERE LOWER(name) = LOWER(?)
      LIMIT 1
    `).bind(artistName),
    c.env.DB.prepare(`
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
    c.env.DB.prepare(`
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
    c.env.DB.prepare(`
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
    c.env.DB.prepare(`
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
    c,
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
};

vaultRouter.get("/api/vault/artist", handleArtistDive);
vaultRouter.get("/api/vault/artist-dive", handleArtistDive);
vaultRouter.get("/api/vault/artist/:name", handleArtistDive);
vaultRouter.get("/api/vault/artist-dive/:name", handleArtistDive);
vaultRouter.get("/vault/artist", handleArtistDive);
vaultRouter.get("/vault/artist-dive", handleArtistDive);
vaultRouter.get("/vault/artist/:name", handleArtistDive);
vaultRouter.get("/vault/artist-dive/:name", handleArtistDive);

// 13. D1: Batch Ingest
vaultRouter.post("/api/vault/batch-ingest", async (c) => {
  const userId = c.get("userId");
  const body = (await c.req.json().catch(() => ({}))) as any;
  const rawRecords = Array.isArray(body) ? body : body.records;
  const requestUserId = body.userId || userId;

  if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
    return c.json({ success: true, processed: 0 });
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
    const rawTs = item?.ts || item?.endTime;
    if (!item || !rawTs) continue;

    // Server-Side Sanitization & Validation
    const trackName = (item.master_metadata_track_name || item.trackName || "").trim();
    const artistName = (item.master_metadata_album_artist_name || item.artistName || "").trim();
    const albumName = (item.master_metadata_album_album_name || "").trim() || "Unknown Album";
    const msPlayed = typeof item.ms_played === "number" ? Math.max(0, item.ms_played) : (typeof item.msPlayed === "number" ? Math.max(0, item.msPlayed) : 0);

    if (!trackName || !artistName) continue;

    const dateObj = new Date(rawTs);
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

    // 1. Global Shared Catalog: Tracks
    trackStatements.push(
      c.env.DB.prepare(`
        INSERT OR IGNORE INTO tracks (id, spotify_id, spotify_uri, name, artist, album_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(trackId, spotifyId, spotifyId ? `spotify:track:${spotifyId}` : null, trackName, artistName, albumName)
    );

    // 2. User-Scoped Isolated: Plays
    playStatements.push(
      c.env.DB.prepare(`
        INSERT INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, timestamp) DO UPDATE SET
          track_uri = CASE WHEN excluded.track_uri LIKE 'spotify:%' THEN excluded.track_uri ELSE plays.track_uri END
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

  // 3. Global Shared Catalog: Artists Rollup
  artistMap.forEach((val, name) => {
    artistStatements.push(
      c.env.DB.prepare(`
        INSERT INTO artists (name, total_ms_played, total_plays)
        VALUES (?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
          total_ms_played = total_ms_played + excluded.total_ms_played,
          total_plays = total_plays + excluded.total_plays
      `).bind(name, val.ms, val.plays)
    );
  });

  // 4. Global Shared Catalog: Albums Rollup
  albumMap.forEach((val, key) => {
    albumStatements.push(
      c.env.DB.prepare(`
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
        await c.env.DB.batch(sub);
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
    await c.env.DB.prepare("PRAGMA optimize;").run();
  } catch (err) {
    console.warn("[Worker] PRAGMA optimize warning:", err);
  }

  return c.json({
    success: true,
    processed: cleanedCount,
    rawReceived: rawRecords.length,
    userId: requestUserId,
  });
});
