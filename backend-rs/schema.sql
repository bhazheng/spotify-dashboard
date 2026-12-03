-- ====================================================================
-- Cloudflare D1 Database Schema - Optimized Storage & Covering Index Architecture
-- Relational Integrity: Global Shared Catalog (artists -> albums -> tracks) -> User Plays
-- Designed for minimal D1 rows-read (covering indexes + COLLATE NOCASE exact seeks)
-- ====================================================================

-- Enable Foreign Key Constraint Enforcement in SQLite
PRAGMA foreign_keys = ON;

-- 1. Global Shared Catalog: Artists (Parent Entity)
CREATE TABLE IF NOT EXISTS artists (
    id TEXT,                                      -- 22-char Spotify Artist ID (e.g. 7Ln80tUS6He07XvHI8qqHH)
    name TEXT PRIMARY KEY COLLATE NOCASE,         -- Canonical Artist Name (NOCASE PK index)
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    spotify_uri TEXT,                             -- Spotify Artist URI (e.g. spotify:artist:7Ln80tUS6He07XvHI8qqHH)
    followers INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0,
    needs_enrichment INTEGER DEFAULT 1
);

-- 2. Global Shared Catalog: Albums (Child of Artists)
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,                          -- 22-char Spotify Album ID or Canonical ID (${name}:::${artist})
    spotify_id TEXT,                              -- 22-char Spotify Album ID (e.g. 4aawyAB9vmqN3uQ7FjRGTy)
    spotify_uri TEXT,                             -- Spotify Album URI (e.g. spotify:album:4aawyAB9vmqN3uQ7FjRGTy)
    name TEXT NOT NULL COLLATE NOCASE,
    artist TEXT NOT NULL COLLATE NOCASE,          -- References artists(name)
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT,
    FOREIGN KEY (artist) REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_albums_name_artist ON albums(name COLLATE NOCASE, artist COLLATE NOCASE);

-- 3. Global Shared Catalog: Tracks (Child of Artists and Albums)
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,                           -- 22-char Spotify Track ID (e.g. 0JBq4P9Jpp37F1PteCgGL1) or Local ID
    spotify_id TEXT,                              -- 22-char Spotify Track ID
    spotify_uri TEXT,                             -- Full URI (e.g. spotify:track:0JBq4P9Jpp37F1PteCgGL1)
    name TEXT NOT NULL COLLATE NOCASE,
    artist TEXT NOT NULL COLLATE NOCASE,          -- References artists(name)
    album_id TEXT,                                -- References albums(id)
    album_name TEXT COLLATE NOCASE,
    album_image_url TEXT,
    audio_preview_url TEXT,
    genres TEXT,
    danceability REAL,
    energy REAL,
    valence REAL,
    tempo REAL,
    acousticness REAL,
    duration_ms INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0,
    needs_enrichment INTEGER DEFAULT 1,
    last_enriched_at INTEGER,
    FOREIGN KEY (artist) REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (album_id) REFERENCES albums(id) ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_tracks_album_artist ON tracks(album_name COLLATE NOCASE, artist COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_tracks_name_artist ON tracks(name COLLATE NOCASE, artist COLLATE NOCASE);

-- 4. User-Scoped Isolated Table: Plays (Child of Tracks)
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    track_uri TEXT NOT NULL,                      -- References tracks(id)
    timestamp INTEGER NOT NULL,
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER DEFAULT 0,
    FOREIGN KEY (track_uri) REFERENCES tracks(id) ON UPDATE CASCADE ON DELETE CASCADE
);

-- Index 1: Enforces Unique Event Constraint + powers O(log N) keyset pagination & duplicate pre-checks
CREATE UNIQUE INDEX IF NOT EXISTS idx_plays_unique_event ON plays(user_id, timestamp);

-- Index 2: Master Time-Range Covering Index (satisfies stats, velocity, golden-hour, calendar,
-- duration, sessions, discovery, top-artists, top-tracks, albums & genres without touching plays table heap)
CREATE INDEX IF NOT EXISTS idx_plays_user_ts_ms_track ON plays(user_id, timestamp, ms_played, track_uri);

-- Index 3: Track-Scoped Covering Index (satisfies artist-dive, album-dive & track-dive in O(k) rows instead of full user scan)
CREATE INDEX IF NOT EXISTS idx_plays_user_track_ts_ms ON plays(user_id, track_uri, timestamp, ms_played);

-- Drop superseded narrow indexes to eliminate redundant storage and write amplification
DROP INDEX IF EXISTS idx_plays_user_timestamp_ms;
DROP INDEX IF EXISTS idx_plays_user_track_ms;

-- Update SQLite query planner statistics (sqlite_stat1)
ANALYZE;
PRAGMA optimize;
