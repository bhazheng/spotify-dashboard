import { NextRequest, NextResponse } from "next/server";
import { RestResponse, PreprocessingService } from "@/server";

export const dynamic = "force-dynamic";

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

    // 2. Direct Cloudflare D1 Binding via Worker Global/Process Context
    const d1Database =
      (globalThis as any).DB ||
      (process as any).env?.DB ||
      (globalThis as any).process?.env?.DB ||
      (globalThis as any).__env__?.DB;

    if (d1Database && typeof d1Database.prepare === "function") {
      const trackStatements: any[] = [];
      const playStatements: any[] = [];
      const artistStatements: any[] = [];
      const albumStatements: any[] = [];

      // A. Tracks statements (Populated with 22-char ID, spotify_id, and spotify_uri)
      tracksMap.forEach((track: any) => {
        trackStatements.push(
          d1Database.prepare(`
            INSERT OR IGNORE INTO tracks (id, spotify_id, spotify_uri, name, artist, album_name)
            VALUES (?, ?, ?, ?, ?, ?)
          `).bind(track.id, track.spotify_id || null, track.spotify_uri || null, track.name, track.artist, track.albumName)
        );
      });

      // B. Plays statements
      cleanedPlays.forEach((p) => {
        playStatements.push(
          d1Database.prepare(`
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
          d1Database.prepare(`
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
          d1Database.prepare(`
            INSERT INTO albums (id, name, artist, total_ms_played, total_plays)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `).bind(id, alb.name, alb.artist, alb.ms, alb.plays)
        );
      });

      // Execute safe batch chunks in relational hierarchy:
      // 1. Artists (Parents)
      for (let i = 0; i < artistStatements.length; i += 50) {
        const sub = artistStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      // 2. Albums (Children of Artists)
      for (let i = 0; i < albumStatements.length; i += 50) {
        const sub = albumStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      // 3. Tracks (Children of Artists & Albums)
      for (let i = 0; i < trackStatements.length; i += 50) {
        const sub = trackStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }
      // 4. Plays (Children of Tracks)
      for (let i = 0; i < playStatements.length; i += 50) {
        const sub = playStatements.slice(i, i + 50);
        if (sub.length > 0) await d1Database.batch(sub);
      }

      return RestResponse.success({
        success: true,
        processed: cleanedPlays.length,
        metrics,
        target: "d1-native-binding",
      });
    }

    return RestResponse.success({
      success: true,
      processed: cleanedPlays.length,
      metrics,
      target: "server-processed",
    });
  } catch (error) {
    console.error("[POST /api/vault/ingest] Error:", error);
    return RestResponse.serverError(error);
  }
}
