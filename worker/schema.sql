-- ====================================================================
-- Cloudflare D1 Database Schema - Multi-User Architecture
-- Relational Integrity: Global Shared Catalog (artists -> albums -> tracks) -> User Plays
-- Strict Primary Keys, Foreign Keys, Cascades, and 22-Char Spotify IDs
-- ====================================================================

-- Enable Foreign Key Constraint Enforcement in SQLite
PRAGMA foreign_keys = ON;

-- 1. Global Shared Catalog: Artists (Parent Entity)
CREATE TABLE IF NOT EXISTS artists (
    id TEXT,                                      -- 22-char Spotify Artist ID (e.g. 7Ln80tUS6He07XvHI8qqHH)
    name TEXT PRIMARY KEY,                        -- Canonical Artist Name (Primary Key)
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    spotify_uri TEXT,                             -- Spotify Artist URI (e.g. spotify:artist:7Ln80tUS6He07XvHI8qqHH)
    followers INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0,
    needs_enrichment INTEGER DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_artists_id ON artists(id);
CREATE INDEX IF NOT EXISTS idx_artists_spotify_uri ON artists(spotify_uri);
CREATE INDEX IF NOT EXISTS idx_artists_plays ON artists(total_plays DESC);
CREATE INDEX IF NOT EXISTS idx_artists_ms ON artists(total_ms_played DESC);

-- 2. Global Shared Catalog: Albums (Child of Artists)
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,                          -- 22-char Spotify Album ID or Canonical ID (${name}:::${artist})
    spotify_id TEXT,                              -- 22-char Spotify Album ID (e.g. 4aawyAB9vmqN3uQ7FjRGTy)
    spotify_uri TEXT,                             -- Spotify Album URI (e.g. spotify:album:4aawyAB9vmqN3uQ7FjRGTy)
    name TEXT NOT NULL,
    artist TEXT NOT NULL,                         -- References artists(name)
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT,
    FOREIGN KEY (artist) REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_albums_spotify_id ON albums(spotify_id);
CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist);

-- 3. Global Shared Catalog: Tracks (Child of Artists and Albums)
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,                           -- 22-char Spotify Track ID (e.g. 0JBq4P9Jpp37F1PteCgGL1) or Local ID
    spotify_id TEXT,                              -- 22-char Spotify Track ID
    spotify_uri TEXT,                             -- Full URI (e.g. spotify:track:0JBq4P9Jpp37F1PteCgGL1)
    name TEXT NOT NULL,
    artist TEXT NOT NULL,                         -- References artists(name)
    album_id TEXT,                                -- References albums(id)
    album_name TEXT,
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

CREATE INDEX IF NOT EXISTS idx_tracks_spotify_id ON tracks(spotify_id);
CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
CREATE INDEX IF NOT EXISTS idx_tracks_album_id ON tracks(album_id);
CREATE INDEX IF NOT EXISTS idx_tracks_enrichment ON tracks(needs_enrichment);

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

-- Strict Unique Constraint: Prevents duplicate stream logs if user re-uploads same history
CREATE UNIQUE INDEX IF NOT EXISTS idx_plays_unique_event ON plays(user_id, track_uri, timestamp);

-- Covering Indexes for Ultra-Fast Analytics & ML Queries
CREATE INDEX IF NOT EXISTS idx_plays_user_timestamp ON plays(user_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_user_track ON plays(user_id, track_uri);
CREATE INDEX IF NOT EXISTS idx_plays_is_skip ON plays(is_skip);
CREATE INDEX IF NOT EXISTS idx_plays_covering_analytics ON plays(user_id, timestamp, track_uri, ms_played);
