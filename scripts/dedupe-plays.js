const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");

const dbPaths = [
  ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/120f7f79c6e27dfc43bcd3c333f0b90a3477eeed335e85e10bde9bb68e5ae7ba.sqlite",
  ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/f370b5b6533f3f0ae3450e44d4dc5b75f2aac1bea3302211c039bf6c10cdf79c.sqlite",
  "worker/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/f370b5b6533f3f0ae3450e44d4dc5b75f2aac1bea3302211c039bf6c10cdf79c.sqlite"
];

for (const dbPath of dbPaths) {
  console.log(`\n========================================`);
  console.log(`Processing: ${dbPath}`);
  console.log(`========================================`);

  const db = new DatabaseSync(dbPath);

  const beforePlays = db.prepare("SELECT COUNT(*) as c FROM plays").get().c;
  const beforeStreams = db.prepare("SELECT COUNT(*) as c FROM plays WHERE ms_played >= 10000").get().c;
  const beforeHours = db.prepare("SELECT ROUND(SUM(ms_played)/3600000.0, 2) as h FROM plays WHERE ms_played >= 10000").get().h;
  console.log(`Before: Total Plays = ${beforePlays}, Streams (>=10s) = ${beforeStreams}, Hours = ${beforeHours}`);

  // Step 1: Delete local: duplicate plays where a spotify: track exists at the same timestamp
  const delRes = db.prepare(`
    DELETE FROM plays 
    WHERE track_uri LIKE 'local:%' 
      AND timestamp IN (
        SELECT timestamp FROM plays WHERE track_uri LIKE 'spotify:%'
      )
  `).run();
  console.log(`Deleted ${delRes.changes} redundant 'local:' duplicate plays.`);

  // Step 2: Handle any remaining duplicate playback events at the exact same millisecond for the same user
  const delRemaining = db.prepare(`
    DELETE FROM plays
    WHERE id NOT IN (
      SELECT MIN(id)
      FROM plays
      GROUP BY user_id, timestamp
    )
  `).run();
  console.log(`Deleted ${delRemaining.changes} additional timestamp collision duplicates.`);

  // Step 3: Clean up orphaned tracks
  const orphanTracks = db.prepare(`
    DELETE FROM tracks
    WHERE id NOT IN (
      SELECT DISTINCT track_uri FROM plays
    )
  `).run();
  console.log(`Deleted ${orphanTracks.changes} orphaned tracks.`);

  // Step 4: Recalculate artists summary table
  db.prepare(`
    UPDATE artists 
    SET total_plays = (
      SELECT COUNT(*) 
      FROM plays p 
      JOIN tracks t ON p.track_uri = t.id 
      WHERE t.artist = artists.name
    ),
    total_ms_played = (
      SELECT COALESCE(SUM(p.ms_played), 0) 
      FROM plays p 
      JOIN tracks t ON p.track_uri = t.id 
      WHERE t.artist = artists.name
    )
  `).run();

  // Step 5: Recalculate albums summary table
  db.prepare(`
    UPDATE albums 
    SET total_plays = (
      SELECT COUNT(*) 
      FROM plays p 
      JOIN tracks t ON p.track_uri = t.id 
      WHERE t.album_name = albums.name AND t.artist = albums.artist
    ),
    total_ms_played = (
      SELECT COALESCE(SUM(p.ms_played), 0) 
      FROM plays p 
      JOIN tracks t ON p.track_uri = t.id 
      WHERE t.album_name = albums.name AND t.artist = albums.artist
    )
  `).run();

  // Optimize & Vacuum
  db.prepare("PRAGMA optimize").run();
  db.prepare("VACUUM").run();

  const afterPlays = db.prepare("SELECT COUNT(*) as c FROM plays").get().c;
  const afterStreams = db.prepare("SELECT COUNT(*) as c FROM plays WHERE ms_played >= 10000").get().c;
  const afterHours = db.prepare("SELECT ROUND(SUM(ms_played)/3600000.0, 2) as h FROM plays WHERE ms_played >= 10000").get().h;
  console.log(`After:  Total Plays = ${afterPlays}, Streams (>=10s) = ${afterStreams}, Hours = ${afterHours}`);
}

console.log("\nAll SQLite D1 databases successfully deduplicated!");
