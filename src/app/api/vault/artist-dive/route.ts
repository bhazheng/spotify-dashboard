import { NextRequest } from "next/server";
import { DeepDiveService, spotifyFetch, RestResponse } from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      artistName,
      plays,
      dateRange,
      timezone,
      accessToken,
    }: {
      artistName: string;
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
      accessToken?: string;
    } = body;

    if (!artistName || !plays || !Array.isArray(plays)) {
      return RestResponse.badRequest("Invalid payload. Required 'artistName' string and 'plays' array.");
    }

    const data = DeepDiveService.getArtistDeepDive(artistName, plays, dateRange, timezone);

    // Non-blocking enrichment if missing
    if (accessToken && !data.imageUrl) {
      try {
        const query = encodeURIComponent(`artist:${artistName}`);
        const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
        const artistItem = apiData?.artists?.items?.[0];
        if (artistItem) {
          data.imageUrl = artistItem.images?.[0]?.url;
          data.genres = artistItem.genres;
          data.followers = artistItem.followers?.total;
          data.popularity = artistItem.popularity;
          data.spotifyUri = artistItem.uri;
        }
      } catch {
        // Handled silently
      }
    }

    return RestResponse.success(data, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error("[POST /api/vault/artist-dive] Error:", error);
    return RestResponse.serverError(error);
  }
}
