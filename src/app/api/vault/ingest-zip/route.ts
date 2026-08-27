import { NextRequest, NextResponse } from "next/server";
import { RestResponse, PreprocessingService, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import JSZip from "jszip";

export const dynamic = "force-dynamic";
export const maxDuration = 120; // 2 minutes for processing large extended streaming history ZIP archives

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "https://spotify-dashboard.bhazheng.workers.dev";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    endpoint: "/api/vault/ingest-zip",
    method: "POST",
    description: "Multi-part ZIP ingest endpoint for Spotify Extended Streaming History files.",
    timestamp: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const formUserId = formData.get("userId") as string;

    if (!file) {
      return RestResponse.badRequest("No ZIP file provided in upload payload.");
    }

    const userId = formUserId || (session?.user as any)?.id || session?.user?.email || "default-user";

    // 1. Detect Native Cloudflare OpenNext Bindings (D1 + R2)
    let d1Database: any = null;
    let r2Bucket: any = null;

    try {
      const { env } = await getCloudflareContext({ async: true });
      if (env) {
        if ((env as any).DB) d1Database = (env as any).DB;
        if ((env as any).BUCKET) r2Bucket = (env as any).BUCKET;
      }
    } catch {
      const localEnv = (process as any).env || (globalThis as any).env || (globalThis as any);
      if (localEnv?.DB && typeof localEnv.DB.prepare === "function") d1Database = localEnv.DB;
      if (localEnv?.BUCKET && typeof localEnv.BUCKET.put === "function") r2Bucket = localEnv.BUCKET;
    }

    // 2. Production Native Binding Backup to Cloudflare R2
    const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
    const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
    const fileBuffer = await file.arrayBuffer();

    if (r2Bucket && typeof r2Bucket.put === "function") {
      try {
        await r2Bucket.put(latestKey, fileBuffer, {
          httpMetadata: { contentType: "application/zip" },
          customMetadata: { userId, sizeBytes: String(file.size), uploadedAt: new Date().toISOString() },
        });
      } catch (r2Err) {
        console.warn("[ingest-zip] R2 put warning:", r2Err);
      }
    } else if (WORKER_URL && !WORKER_URL.includes("localhost") && !WORKER_URL.includes("127.0.0.1")) {
      // Fallback forward ZIP to Cloudflare Edge Worker
      try {
        const workerFormData = new FormData();
        workerFormData.append("file", file);
        workerFormData.append("userId", userId);
        fetch(`${WORKER_URL}/api/vault/backup-zip`, {
          method: "POST",
          body: workerFormData,
        }).catch(() => {});
      } catch {
        // non-blocking
      }
    }

    // 2. Server-Side ZIP Extraction
    const zip = new JSZip();
    const zipContent = await zip.loadAsync(fileBuffer);

    const historyFiles: JSZip.JSZipObject[] = [];
    zipContent.forEach((relativePath, zipEntry) => {
      const isStreamingAudio =
        (relativePath.includes("Streaming_History_Audio_") || relativePath.includes("endsong_")) &&
        relativePath.endsWith(".json");
      if (isStreamingAudio && !zipEntry.dir) {
        historyFiles.push(zipEntry);
      }
    });

    if (historyFiles.length === 0) {
      return RestResponse.badRequest(
        "No Streaming History Audio JSON files found inside the ZIP archive. Please ensure this is the Spotify Extended Streaming History zip."
      );
    }

    const rawRecords: any[] = [];
    for (let i = 0; i < historyFiles.length; i++) {
      const jsonString = await historyFiles[i].async("string");
      try {
        const chunkData = JSON.parse(jsonString);
        if (Array.isArray(chunkData)) {
          rawRecords.push(...chunkData);
        }
      } catch {
        // skip corrupted JSON chunk
      }
    }

    // 3. Server-Side Data Preprocessing & Sanitization Pipeline
    const { cleanedPlays, tracksMap, artistsMap, albumsMap, metrics } = PreprocessingService.processRawBatch(rawRecords);

    // 4. Ultra-Fast High-Performance Ingestion into D1 SQL
    if (d1Database && typeof d1Database.prepare === "function") {
      // Helper for multi-row VALUES batching (drastically reduces D1 subrequest count & execution time)
      const insertPlaysChunked = async (plays: typeof cleanedPlays) => {
        const CHUNK_SIZE = 25; // 25 rows per statement * 7 params = 175 bind parameters (well below SQLite 999 limit)
        const statements: any[] = [];

        for (let i = 0; i < plays.length; i += CHUNK_SIZE) {
          const chunk = plays.slice(i, i + CHUNK_SIZE);
          const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ");
          const sql = `INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform) VALUES ${placeholders}`;
          const params: any[] = [];
          for (const p of chunk) {
            params.push(userId, p.trackId, p.timestamp, p.msPlayed, p.reasonStart, p.reasonEnd, p.platform);
          }
          statements.push(d1Database.prepare(sql).bind(...params));
        }

        // Execute in batches of 20 multi-row statements (= 500 rows per batch call)
        for (let i = 0; i < statements.length; i += 20) {
          const sub = statements.slice(i, i + 20);
          if (sub.length > 0) {
            await d1Database.batch(sub);
          }
        }
      };

      const insertTracksChunked = async (tracks: any[]) => {
        const CHUNK_SIZE = 25;
        const statements: any[] = [];

        for (let i = 0; i < tracks.length; i += CHUNK_SIZE) {
          const chunk = tracks.slice(i, i + CHUNK_SIZE);
          const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
          const sql = `INSERT OR IGNORE INTO tracks (id, spotify_id, spotify_uri, name, artist, album_name) VALUES ${placeholders}`;
          const params: any[] = [];
          for (const t of chunk) {
            params.push(t.id, t.spotify_id || null, t.spotify_uri || null, t.name, t.artist, t.albumName);
          }
          statements.push(d1Database.prepare(sql).bind(...params));
        }

        for (let i = 0; i < statements.length; i += 20) {
          const sub = statements.slice(i, i + 20);
          if (sub.length > 0) {
            await d1Database.batch(sub);
          }
        }
      };

      const artistStatements: any[] = [];
      artistsMap.forEach((art, name) => {
        artistStatements.push(
          d1Database.prepare(`
            INSERT INTO artists (name, total_ms_played, total_plays)
            VALUES (?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `).bind(name, art.ms, art.plays)
        );
      });

      const albumStatements: any[] = [];
      albumsMap.forEach((alb, id) => {
        albumStatements.push(
          d1Database.prepare(`
            INSERT INTO albums (id, name, artist, total_ms_played, total_plays)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `).bind(id, alb.name, alb.artist, alb.ms, alb.plays)
        );
      });

      // Execute in strict relational order: Artists -> Albums -> Tracks -> Plays
      for (let i = 0; i < artistStatements.length; i += 50) {
        const sub = artistStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }

      for (let i = 0; i < albumStatements.length; i += 50) {
        const sub = albumStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }

      await insertTracksChunked(Array.from(tracksMap.values()));
      await insertPlaysChunked(cleanedPlays);

      try {
        await d1Database.prepare("PRAGMA optimize;").run();
      } catch (err) {
        console.warn("[ingest-zip] PRAGMA optimize warning:", err);
      }
    } else {
      // Local Dev / Non-native D1 Worker Forwarding
      if (WORKER_URL && !WORKER_URL.includes("localhost") && !WORKER_URL.includes("127.0.0.1")) {
        try {
          await fetch(`${WORKER_URL}/api/vault/batch-ingest`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-User-Id": userId,
            },
            body: JSON.stringify({
              userId,
              records: cleanedPlays.map((p) => ({
                ts: new Date(p.timestamp).toISOString(),
                ms_played: p.msPlayed,
                master_metadata_track_name: p.trackName,
                master_metadata_album_artist_name: p.artistName,
                master_metadata_album_album_name: p.albumName,
                spotify_track_uri: p.trackId,
                reason_start: p.reasonStart,
                reason_end: p.reasonEnd,
                platform: p.platform,
              })),
            }),
          });
        } catch (err) {
          console.warn("External worker D1 batch ingest proxy skipped:", err);
        }
      }
    }

    // 5. Server-Side Aggregate Initial Summary Calculation
    const totalMsPlayed = cleanedPlays.reduce((sum, p) => sum + p.msPlayed, 0);
    const sortedArtists = Array.from(artistsMap.entries())
      .map(([name, val]) => ({ name, plays: val.plays, ms: val.ms }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 50);

    const trackPlayCounts = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
    cleanedPlays.forEach((p) => {
      let t = trackPlayCounts.get(p.trackId);
      if (!t) {
        t = { name: p.trackName, artist: p.artistName, plays: 0, ms: 0 };
        trackPlayCounts.set(p.trackId, t);
      }
      t.plays++;
      t.ms += p.msPlayed;
    });

    const sortedTracks = Array.from(trackPlayCounts.entries())
      .map(([uri, val]) => ({ uri, name: val.name, artist: val.artist, plays: val.plays, ms: val.ms }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 50);

    const firstPlay = cleanedPlays[0]?.timestamp ? new Date(cleanedPlays[0].timestamp).toISOString() : "Unknown";
    const lastPlay = cleanedPlays[cleanedPlays.length - 1]?.timestamp ? new Date(cleanedPlays[cleanedPlays.length - 1].timestamp).toISOString() : "Unknown";

    return RestResponse.success({
      success: true,
      processed: cleanedPlays.length,
      metrics,
      summary: {
        totalPlays: cleanedPlays.length,
        totalMsPlayed,
        firstPlayDate: firstPlay,
        lastPlayDate: lastPlay,
        topArtists: sortedArtists,
        topTracks: sortedTracks,
        isDataInDatabase: true,
        storageTarget: d1Database ? "cloudflare-d1-r2" : "local-miniflare",
      },
    });
  } catch (error) {
    console.error("[POST /api/vault/ingest-zip] Server Error:", error);
    return RestResponse.serverError(error);
  }
}
