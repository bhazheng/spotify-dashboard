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

    try {
      const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
        "/me/player/recently-played?limit=50",
        token
      );
      return NextResponse.json(data?.items || [], {
        status: 200,
        headers: { "Cache-Control": "private, max-age=15" },
      });
    } catch (err: any) {
      console.warn("[/api/spotify/recently-played] Warning:", err?.message || err);
      return NextResponse.json([], { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json([], { status: 200 });
  }
}
