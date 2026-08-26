import { NextRequest, NextResponse } from "next/server";
import { RestResponse, PreprocessingService } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { records, userId }: { records: any[]; userId?: string } = body;

    if (!records || !Array.isArray(records) || records.length === 0) {
      return RestResponse.badRequest("Missing or invalid 'records' array in payload.");
    }

    const targetUser = userId || req.headers.get("x-user-id") || "default-user";

    // 1. Execute Server-Side Preprocessing & Data Cleaning
    const { cleanedPlays, tracksMap, artistsMap, albumsMap, metrics } = PreprocessingService.processRawBatch(records);

    if (cleanedPlays.length === 0) {
      return RestResponse.success({ success: true, processed: 0, metrics });
    }

    // 2. If running inside Cloudflare Worker with direct env.DB binding
    const cloudflareEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
    if (cloudflareEnv && typeof cloudflareEnv.prepare === "function") {
      const trackStatements: any[] = [];
      const playStatements: any[] = [];
      const artistStatements: any[] = [];
      const albumStatements: any[] = [];

      // A. Tracks statements
      tracksMap.forEach((track) => {
        trackStatements.push(
          cloudflareEnv.prepare(`
            INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
            VALUES (?, ?, ?, ?)
          `).bind(track.id, track.name, track.artist, track.albumName)
        );
      });

      // B. Plays statements
      cleanedPlays.forEach((p) => {
        playStatements.push(
          cloudflareEnv.prepare(`
            INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(
            targetUser,
            p.trackId,
            p.timestamp,
            p.msPlayed,
            p.reasonStart,
            p.reasonEnd,
            p.platform
          )
        );
      });

      // C. Artists statements
      artistsMap.forEach((art, name) => {
        artistStatements.push(
          cloudflareEnv.prepare(`
            INSERT INTO artists (name, total_ms_played, total_plays)
            VALUES (?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `).bind(name, art.ms, art.plays)
        );
      });

      // D. Albums statements
      albumsMap.forEach((alb, id) => {
        albumStatements.push(
          cloudflareEnv.prepare(`
            INSERT INTO albums (id, name, artist, total_ms_played, total_plays)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `).bind(id, alb.name, alb.artist, alb.ms, alb.plays)
        );
      });

      // Execute safe batch chunks of 50
      for (let i = 0; i < trackStatements.length; i += 50) {
        const sub = trackStatements.slice(i, i + 50);
        if (sub.length > 0) await cloudflareEnv.batch(sub);
      }
      for (let i = 0; i < playStatements.length; i += 50) {
        const sub = playStatements.slice(i, i + 50);
        if (sub.length > 0) await cloudflareEnv.batch(sub);
      }
      for (let i = 0; i < artistStatements.length; i += 50) {
        const sub = artistStatements.slice(i, i + 50);
        if (sub.length > 0) await cloudflareEnv.batch(sub);
      }
      for (let i = 0; i < albumStatements.length; i += 50) {
        const sub = albumStatements.slice(i, i + 50);
        if (sub.length > 0) await cloudflareEnv.batch(sub);
      }

      return RestResponse.success({ success: true, processed: cleanedPlays.length, metrics, target: "direct-d1-binding" });
    }

    // 3. Fallback: Server-to-Server forward to Cloudflare Worker API
    const workerRes = await fetch(`${WORKER_URL}/api/vault/batch-ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Id": targetUser,
      },
      body: JSON.stringify({
        userId: targetUser,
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

    if (!workerRes.ok) {
      const errText = await workerRes.text();
      return NextResponse.json({ error: `Worker error: ${errText}` }, { status: workerRes.status });
    }

    const data = await workerRes.json();
    return RestResponse.success({ ...data, metrics });
  } catch (error) {
    console.error("[POST /api/vault/ingest] Error:", error);
    return RestResponse.serverError(error);
  }
}
