import { NextRequest, NextResponse } from "next/server";
import { AnalyticsService, RestResponse, auth } from "@/server";
import { DateRangeFilter, ClientTimezoneInfo, PlayLog } from "@/shared/types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { unstable_cache } from "next/cache";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

// Helper to fetch entire raw history from either native D1 or Miniflare fallback
async function getRawPlaysForUser(userId: string): Promise<PlayLog[]> {
  let rawPlays: PlayLog[] = [];
  let d1Succeeded = false;
  let d1Database: any = null;

  try {
    const { env } = await getCloudflareContext({ async: true });
    if (env && (env as any).DB) d1Database = (env as any).DB;
  } catch {
    const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
    if (localEnv && typeof localEnv.prepare === "function") d1Database = localEnv;
  }

  if (d1Database) {
    try {
      const PAGE_SIZE = 10000;
      let offset = 0;
      let hasMore = true;

      while (hasMore) {
        const res = await d1Database.prepare(`
          SELECT 
            p.timestamp as ts,
            p.ms_played,
            t.name as master_metadata_track_name,
            t.artist as master_metadata_album_artist_name,
            t.album_name as master_metadata_album_album_name,
            t.album_image_url,
            p.reason_start,
            p.reason_end,
            p.platform,
            t.id as spotify_track_uri
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ?
          ORDER BY p.timestamp ASC
          LIMIT ? OFFSET ?
        `).bind(userId, PAGE_SIZE, offset).all();

        const rows = res.results || [];
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          rawPlays.push({
            ts: new Date(row.ts).toISOString(),
            ms_played: row.ms_played,
            master_metadata_track_name: row.master_metadata_track_name,
            master_metadata_album_artist_name: row.master_metadata_album_artist_name,
            master_metadata_album_album_name: row.master_metadata_album_album_name,
            album_image_url: row.album_image_url,
            reason_start: row.reason_start,
            reason_end: row.reason_end,
            platform: row.platform,
            spotify_track_uri: row.spotify_track_uri,
          });
        }

        if (rows.length < PAGE_SIZE) {
          hasMore = false;
        } else {
          offset += PAGE_SIZE;
        }
      }
      d1Succeeded = true;
    } catch (err: any) {
      console.warn("[analytics] Local D1 Binding failed. Falling back to chunked Miniflare proxy...");
      d1Succeeded = false;
    }
  }

  if (!d1Succeeded) {
    const PAGE_SIZE = 10000;
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      try {
        const workerRes = await fetch(
          `${WORKER_URL}/api/vault/plays?userId=${encodeURIComponent(userId)}&start=0&end=9999999999999&limit=${PAGE_SIZE}&offset=${offset}`,
          { headers: { "X-User-Id": userId } }
        );

        if (workerRes.ok) {
          const data = await workerRes.json();
          if (Array.isArray(data) && data.length > 0) {
            for (let i = 0; i < data.length; i++) {
              const row = data[i];
              rawPlays.push({
                ...row,
                ts: row.ts ? new Date(row.ts).toISOString() : new Date().toISOString(),
              });
            }

            if (data.length < PAGE_SIZE) {
              hasMore = false;
            } else {
              offset += PAGE_SIZE;
            }
          } else {
            hasMore = false;
          }
        } else {
          hasMore = false;
        }
      } catch (fetchErr) {
        console.warn("[analytics] Worker proxy batch fetch warning:", fetchErr);
        hasMore = false;
      }
    }
  }

  return rawPlays;
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const tzOffset = searchParams.get("tzOffset") ? Number(searchParams.get("tzOffset")) : 0;

    // Use Next.js unstable_cache to memoize the final computed analytics
    // The query planner avoids fetching the 100k JSONs over and over!
    const getCachedAnalytics = unstable_cache(
      async (uid: string, s: number, e: number, tz: number) => {
        const rawPlays = await getRawPlaysForUser(uid);
        if (!rawPlays || rawPlays.length === 0) return null;

        const timezone: ClientTimezoneInfo = { offsetMinutes: tz, timeZone: "UTC" };
        const dateRange: DateRangeFilter = s > 0 ? { start: s, end: e } : { start: 0, end: Date.now() };

        return AnalyticsService.computeVaultAnalytics(rawPlays, dateRange, timezone);
      },
      ['vault-analytics', userId, String(start), String(end), String(tzOffset)],
      { revalidate: 3600, tags: [`vault-analytics-${userId}`] }
    );

    const result = await getCachedAnalytics(userId, start, end, tzOffset);

    if (!result) return RestResponse.success(null);

    return RestResponse.success(result, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
  } catch (error) {
    console.error("[GET /api/vault/analytics] Error:", error);
    return RestResponse.serverError(error);
  }
}
