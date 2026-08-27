import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!artistName) {
      return RestResponse.badRequest("Missing required query parameter: 'artistName'.");
    }

    const batchRes = await D1Client.batch([
      {
        sql: `
          SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
          FROM artists
          WHERE LOWER(name) = LOWER(?)
          LIMIT 1
        `,
        params: [artistName],
      },
      {
        sql: `
          SELECT 
            t.name,
            t.id as uri,
            t.album_image_url as albumImageUrl,
            t.audio_preview_url as audioPreviewUrl,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          GROUP BY t.id
          ORDER BY plays DESC
          LIMIT 20
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT 
            t.album_name as name,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND t.album_name IS NOT NULL
          GROUP BY t.album_name
          ORDER BY plays DESC
          LIMIT 15
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT 
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          GROUP BY ym
          ORDER BY ym ASC
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT 
            COUNT(p.id) as totalPlays,
            SUM(p.ms_played) as totalMs
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
        `,
        params: [userId, artistName],
      },
    ]);

    const artistInfo: any = batchRes[0]?.results?.[0] || { name: artistName };
    const totals: any = batchRes[4]?.results?.[0] || {};

    return RestResponse.success(
      {
        name: artistInfo.name || artistName,
        imageUrl: artistInfo.imageUrl,
        genres: artistInfo.genres ? (typeof artistInfo.genres === "string" ? artistInfo.genres.split(",") : artistInfo.genres) : [],
        spotifyUri: artistInfo.spotifyUri,
        totalPlays: totals.totalPlays || 0,
        totalMs: totals.totalMs || 0,
        topTracks: batchRes[1]?.results || [],
        topAlbums: batchRes[2]?.results || [],
        timeline: batchRes[3]?.results || [],
      },
      { cacheControl: "private, max-age=300, stale-while-revalidate=86400" }
    );
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
