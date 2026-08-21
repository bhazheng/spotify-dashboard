import { NextRequest, NextResponse } from "next/server";
import { DeepDiveService, spotifyFetch } from "@/server";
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
      return NextResponse.json({ error: "Invalid artist payload" }, { status: 400 });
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
      } catch (err) {
        // Handled silently
      }
    }

    return new NextResponse(JSON.stringify(data), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[POST /api/vault/artist-dive] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
