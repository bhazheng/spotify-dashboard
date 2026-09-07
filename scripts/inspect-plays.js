const { DatabaseSync } = require("node:sqlite");

const dbPath = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/120f7f79c6e27dfc43bcd3c333f0b90a3477eeed335e85e10bde9bb68e5ae7ba.sqlite";
const db = new DatabaseSync(dbPath);

console.log("=== 1. TOTAL ROWS IN PLAYS ===");
console.log(db.prepare("SELECT COUNT(*) as total_rows FROM plays").get());

console.log("\n=== 2. TOTAL STREAMS (ms_played >= 10000) ===");
console.log(db.prepare("SELECT COUNT(*) as streams_gte_10s, ROUND(SUM(ms_played)/3600000.0, 2) as total_hours FROM plays WHERE ms_played >= 10000").get());

console.log("\n=== 3. TRACK URI BREAKDOWN ===");
const breakdown = db.prepare(`
  SELECT 
    CASE 
      WHEN track_uri LIKE 'spotify:%' THEN 'Spotify Track (spotify:track:...)'
      WHEN track_uri LIKE 'local:%' THEN 'Local/Fallback Track (local:...)'
      ELSE 'Other'
    END as uri_type,
    COUNT(*) as total_plays,
    COUNT(CASE WHEN ms_played >= 10000 THEN 1 END) as plays_gte_10s,
    ROUND(SUM(ms_played)/3600000.0, 2) as hours
  FROM plays
  GROUP BY uri_type
`).all();
console.table(breakdown);

console.log("\n=== 4. UNIQUE TIMESTAMPS COUNT ===");
console.log(db.prepare("SELECT COUNT(DISTINCT timestamp) as distinct_timestamps FROM plays").get());

console.log("\n=== 5. SAMPLE DUPLICATE PLAY EVENTS (Identical Timestamp & ms_played) ===");
const samples = db.prepare(`
  SELECT 
    p1.id as local_id,
    p1.track_uri as local_uri,
    p2.id as spotify_id,
    p2.track_uri as spotify_uri,
    datetime(p1.timestamp/1000, 'unixepoch') as played_at,
    p1.ms_played,
    p1.platform
  FROM plays p1
  JOIN plays p2 ON p1.timestamp = p2.timestamp AND p1.id != p2.id
  WHERE p1.track_uri LIKE 'local:%' AND p2.track_uri LIKE 'spotify:%'
  LIMIT 5
`).all();
console.log(samples);
