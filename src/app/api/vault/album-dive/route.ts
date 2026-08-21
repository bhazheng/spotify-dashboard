import { NextRequest, NextResponse } from "next/server";
import { DeepDiveService, spotifyFetch } from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      albumName,
      artistName,
      plays,
      dateRange,
      timezone,
      accessToken,
    }: {
      albumName: string;
      artistName: string;
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
      accessToken?: string;
    } = body;

    if (!albumName || !artistName || !plays || !Array.isArray(plays)) {
      return NextResponse.json({ error: "Invalid album payload" }, { status: 400 });
    }

    const data = DeepDiveService.getAlbumDeepDive(albumName, artistName, plays, dateRange, timezone);

    // Optional background enrichment
    if (accessToken && !data.imageUrl) {
      try {
        const query = encodeURIComponent(`album:${albumName} artist:${artistName}`);
        const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=album&limit=1`, accessToken);
        const found = searchRes?.albums?.items?.[0];
        if (found) {
          data.imageUrl = found.images?.[0]?.url;
          data.spotifyUri = found.uri;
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
    console.error("[POST /api/vault/album-dive] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
