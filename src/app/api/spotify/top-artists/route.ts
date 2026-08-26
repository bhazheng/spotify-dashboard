import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get("time_range") || "medium_term";
    const limit = searchParams.get("limit") || "50";

    const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
      `/me/top/artists?time_range=${timeRange}&limit=${limit}`,
      session.accessToken
    );

    return NextResponse.json(data?.items || [], {
      status: 200,
      headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch top artists" }, { status: 500 });
  }
}
