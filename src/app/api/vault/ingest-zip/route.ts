import { NextRequest, NextResponse } from "next/server";
import { RestResponse, PreprocessingService, auth } from "@/server";
import JSZip from "jszip";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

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

    // Detect Cloudflare Bindings (Available in Production OpenNext Monolith)
    const r2Bucket =
      (globalThis as any).BUCKET ||
      (process as any).env?.BUCKET ||
      (globalThis as any).process?.env?.BUCKET ||
      (globalThis as any).__env__?.BUCKET;

    const d1Database =
      (globalThis as any).DB ||
      (process as any).env?.DB ||
      (globalThis as any).process?.env?.DB ||
      (globalThis as any).__env__?.DB;

    // --- LOCAL DEVELOPMENT FALLBACK ROUTING ---
    // If we are running in `next dev` on localhost and bindings are missing, proxy the ZIP directly to the local miniflare worker
    if (!r2Bucket || !d1Database) {
      console.log("[ingest-zip] Local dev mode detected. Forwarding ZIP to local worker proxy at", WORKER_URL);
      const workerFormData = new FormData();
      workerFormData.append("file", file);
      workerFormData.append("userId", userId);
      
      try {
        const workerRes = await fetch(`${WORKER_URL}/api/vault/backup-zip`, {
          method: "POST",
          body: workerFormData,
        });

        if (!workerRes.ok) throw new Error("Local worker backup failed");

        // After local backup, we still need to process the json for IndexedDB in the browser,
        // but the D1 ingest can be forwarded. Actually, since the worker only handles D1,
        // let's process it here and forward the JSON batches to the local worker just like production!
      } catch (err) {
        console.error("Local worker backup proxy failed:", err);
      }
    }

    // 1. Production Native Binding Backup to Cloudflare R2
    const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
    const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
    const fileBuffer = await file.arrayBuffer();

    if (r2Bucket && typeof r2Bucket.put === "function") {
      await r2Bucket.put(latestKey, fileBuffer, {
        httpMetadata: { contentType: "application/zip" },
        customMetadata: { userId, sizeBytes: String(file.size), uploadedAt: new Date().toISOString() },
      });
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

    // 4. Ingestion into D1 SQL
    if (d1Database && typeof d1Database.prepare === "function") {
      // Production Cloudflare Edge Native Ingestion
      const trackStatements: any[] = [];
      const playStatements: any[] = [];
      const artistStatements: any[] = [];
      const albumStatements: any[] = [];

      tracksMap.forEach((track) => {
        trackStatements.push(
          d1Database.prepare(`
            INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
            VALUES (?, ?, ?, ?)
          `).bind(track.id, track.name, track.artist, track.albumName)
        );
      });

      cleanedPlays.forEach((p) => {
        playStatements.push(
          d1Database.prepare(`
            INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(userId, p.trackId, p.timestamp, p.msPlayed, p.reasonStart, p.reasonEnd, p.platform)
        );
      });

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

      for (let i = 0; i < trackStatements.length; i += 50) {
        const sub = trackStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      for (let i = 0; i < playStatements.length; i += 50) {
        const sub = playStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      for (let i = 0; i < artistStatements.length; i += 50) {
        const sub = artistStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      for (let i = 0; i < albumStatements.length; i += 50) {
        const sub = albumStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
    } else {
      // Local Dev Proxy Fallback for D1
      console.log("[ingest-zip] Sending batch ingest payload to local miniflare worker...");
      try {
        await fetch(`${WORKER_URL}/api/vault/batch-ingest`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-User-Id": userId,
          },
          body: JSON.stringify({
            userId,
            records: cleanedPlays.map(p => ({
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
        console.error("Local worker D1 batch ingest proxy failed:", err);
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
