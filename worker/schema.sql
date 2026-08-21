-- =========================================================
-- Cloudflare D1 Database Schema for Spotify Lifetime Vault
-- =========================================================

-- 1. Table Tracks (Master catalog of unique tracks)
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,                 -- Spotify URI (spotify:track:...) or local:artist:title
    name TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_name TEXT,
    album_image_url TEXT,
    audio_preview_url TEXT,
    genres TEXT,                         -- JSON string: '["indie rock", "alternative"]'
    danceability REAL,
    energy REAL,
    valence REAL,
    tempo REAL,
    acousticness REAL,
    needs_enrichment INTEGER DEFAULT 1,  -- 1 = true, 0 = false
    last_enriched_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
CREATE INDEX IF NOT EXISTS idx_tracks_enrichment ON tracks(needs_enrichment);

-- 2. Table Plays (124,677+ streaming playback history logs)
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_uri TEXT NOT NULL,
    timestamp INTEGER NOT NULL,          -- Unix Epoch timestamp (ms)
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER GENERATED ALWAYS AS (CASE WHEN ms_played < 30000 OR reason_end = 'fwdbtn' THEN 1 ELSE 0 END) STORED,
    FOREIGN KEY (track_uri) REFERENCES tracks(id)
);

CREATE INDEX IF NOT EXISTS idx_plays_timestamp ON plays(timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_track_uri ON plays(track_uri);
CREATE INDEX IF NOT EXISTS idx_plays_is_skip ON plays(is_skip);

-- 3. Table Artists (Lifetime aggregate rollup)
CREATE TABLE IF NOT EXISTS artists (
    name TEXT PRIMARY KEY,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    needs_enrichment INTEGER DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_artists_plays ON artists(total_plays DESC);
CREATE INDEX IF NOT EXISTS idx_artists_ms ON artists(total_ms_played DESC);

-- 4. Table Albums (Lifetime album rollup)
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,                 -- "Album Name::Artist Name"
    name TEXT NOT NULL,
    artist TEXT NOT NULL,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT
);

CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist);
