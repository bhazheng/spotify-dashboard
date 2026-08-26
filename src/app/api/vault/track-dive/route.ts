import { NextRequest } from "next/server";
import { DeepDiveService, spotifyFetch, RestResponse } from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      trackName,
      artistName,
      plays,
      dateRange,
      timezone,
      accessToken,
    }: {
      trackName: string;
      artistName: string;
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
      accessToken?: string;
    } = body;

    if (!trackName || !artistName || !plays || !Array.isArray(plays)) {
      return RestResponse.badRequest("Invalid payload. Required 'trackName', 'artistName' strings and 'plays' array.");
    }

    const data = DeepDiveService.getTrackDeepDive(trackName, artistName, plays, dateRange, timezone);

    // Non-blocking enrichment if missing
    if (accessToken && (!data.albumImageUrl || !data.audioPreviewUrl)) {
      try {
        let spotifyId = data.spotifyUri ? data.spotifyUri.replace("spotify:track:", "") : "";
        if (!spotifyId) {
          const query = encodeURIComponent(`track:${trackName} artist:${artistName}`);
          const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=track&limit=1`, accessToken);
          const found = searchRes?.tracks?.items?.[0];
          if (found) {
            data.spotifyUri = found.uri;
            data.albumName = found.album?.name || data.albumName;
            data.albumImageUrl = found.album?.images?.[0]?.url;
            data.audioPreviewUrl = found.preview_url;
          }
        } else {
          const trackObj = await spotifyFetch<any>(`/tracks/${spotifyId}`, accessToken);
          if (trackObj) {
            data.albumName = trackObj.album?.name || data.albumName;
            data.albumImageUrl = trackObj.album?.images?.[0]?.url;
            data.audioPreviewUrl = trackObj.preview_url;
          }
        }
      } catch {
        // Handled silently
      }
    }

    return RestResponse.success(data, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error("[POST /api/vault/track-dive] Error:", error);
    return RestResponse.serverError(error);
  }
}
