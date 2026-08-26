import { NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
      "/me/player/recently-played?limit=50",
      session.accessToken
    );

    return NextResponse.json(data?.items || [], {
      status: 200,
      headers: { "Cache-Control": "private, max-age=30" },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch recently played" }, { status: 500 });
  }
}
