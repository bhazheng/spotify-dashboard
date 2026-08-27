import { execSync } from "node:child_process";

console.log("=== Starting D1 Schema Migration & Verification ===");

// 1. Fetch current schema PRAGMA table_info from Remote D1
function getRemoteTableInfo(tableName) {
  try {
    const raw = execSync(
      `npx wrangler d1 execute spotify-vault-db --remote --json --command="PRAGMA table_info(${tableName});"`,
      { encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] }
    );
    const parsed = JSON.parse(raw);
    const results = parsed[0]?.results || [];
    return results.map((col) => col.name);
  } catch (err) {
    console.log(`[Info] Table ${tableName} does not exist yet or query skipped.`);
    return [];
  }
}

// 2. Desired columns for each table to ensure 100% compatibility
const requiredColumns = {
  artists: [
    { name: "id", type: "TEXT" },
    { name: "spotify_uri", type: "TEXT" },
    { name: "followers", type: "INTEGER DEFAULT 0" },
    { name: "popularity", type: "INTEGER DEFAULT 0" },
  ],
  albums: [
    { name: "spotify_id", type: "TEXT" },
    { name: "spotify_uri", type: "TEXT" },
  ],
  tracks: [
    { name: "spotify_id", type: "TEXT" },
    { name: "spotify_uri", type: "TEXT" },
    { name: "album_id", type: "TEXT" },
    { name: "duration_ms", type: "INTEGER DEFAULT 0" },
    { name: "popularity", type: "INTEGER DEFAULT 0" },
  ],
  plays: [
    { name: "user_id", type: "TEXT DEFAULT 'default_user'" },
  ],
};

// Check existing columns and execute ALTER TABLE only for missing columns
for (const [table, cols] of Object.entries(requiredColumns)) {
  const existingCols = getRemoteTableInfo(table);
  if (existingCols.length > 0) {
    for (const col of cols) {
      if (!existingCols.includes(col.name)) {
        console.log(`Adding missing column '${col.name}' to table '${table}'...`);
        try {
          execSync(
            `npx wrangler d1 execute spotify-vault-db --remote -y --command="ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.type};"`,
            { stdio: "inherit" }
          );
        } catch (err) {
          console.warn(`Could not add column ${col.name} to ${table}:`, err.message);
        }
      }
    }
  }
}

// 3. Apply base schema.sql (contains CREATE TABLE IF NOT EXISTS and CREATE INDEX IF NOT EXISTS)
console.log("Applying base schema.sql definitions & indexes...");
execSync(`npx wrangler d1 execute spotify-vault-db --remote --file=worker/schema.sql -y`, {
  stdio: "inherit",
});

console.log("=== D1 Schema Migration Completed Successfully ===");
