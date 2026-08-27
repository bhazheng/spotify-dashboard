-- ====================================================================
-- Cloudflare D1 Database Schema - Multi-User Architecture
-- Global Shared Catalog (tracks, artists, albums) + User Scoped (plays)
-- With 100% Strict De-duplication & Idempotent Ingestion Guarantees
-- ====================================================================

-- 1. Global Shared Catalog: Tracks (De-duplicated by Spotify Track ID)
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_name TEXT,
    album_image_url TEXT,
    audio_preview_url TEXT,
    genres TEXT,
    danceability REAL,
    energy REAL,
    valence REAL,
    tempo REAL,
    acousticness REAL,
    needs_enrichment INTEGER DEFAULT 1,
    last_enriched_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
CREATE INDEX IF NOT EXISTS idx_tracks_enrichment ON tracks(needs_enrichment);

-- 2. Global Shared Catalog: Artists (De-duplicated by Artist Name)
CREATE TABLE IF NOT EXISTS artists (
    name TEXT PRIMARY KEY,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    spotify_uri TEXT,
    needs_enrichment INTEGER DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_artists_plays ON artists(total_plays DESC);
CREATE INDEX IF NOT EXISTS idx_artists_ms ON artists(total_ms_played DESC);

-- 3. Global Shared Catalog: Albums (De-duplicated by Album ID)
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    artist TEXT NOT NULL,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT
);

CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist);

-- 4. User-Scoped Isolated Table: Plays (Strict Unique Playback Timestamp Constraint)
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    track_uri TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER DEFAULT 0,
    FOREIGN KEY (track_uri) REFERENCES tracks(id)
);

-- Strict Unique Constraint: Prevents duplicate stream logs if user re-uploads same history
CREATE UNIQUE INDEX IF NOT EXISTS idx_plays_unique_event ON plays(user_id, track_uri, timestamp);

-- Covering Indexes for Ultra-Fast Analytics Queries
CREATE INDEX IF NOT EXISTS idx_plays_user_timestamp ON plays(user_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_user_track ON plays(user_id, track_uri);
CREATE INDEX IF NOT EXISTS idx_plays_is_skip ON plays(is_skip);
CREATE INDEX IF NOT EXISTS idx_plays_covering_analytics ON plays(user_id, timestamp, track_uri, ms_played);
