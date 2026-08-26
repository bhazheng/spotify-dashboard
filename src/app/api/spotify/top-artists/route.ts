import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const token = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json([], { status: 200 });
    }

    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get("time_range") || "medium_term";
    const limit = searchParams.get("limit") || "50";

    try {
      const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=${limit}`,
        token
      );

      return NextResponse.json(data?.items || [], {
        status: 200,
        headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
      });
    } catch (err: any) {
      console.warn("[/api/spotify/top-artists] Error:", err?.message || err);
      return NextResponse.json([], { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json([], { status: 200 });
  }
}
