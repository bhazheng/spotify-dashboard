import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>("/me/player", session.accessToken);
    return NextResponse.json(data || null, {
      status: 200,
      headers: { "Cache-Control": "private, no-cache" },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch playback state" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { action }: { action: "play" | "pause" | "next" | "previous" } = body;

    let endpoint = "/me/player/play";
    let method = "PUT";

    if (action === "pause") {
      endpoint = "/me/player/pause";
      method = "PUT";
    } else if (action === "next") {
      endpoint = "/me/player/next";
      method = "POST";
    } else if (action === "previous") {
      endpoint = "/me/player/previous";
      method = "POST";
    }

    await spotifyFetch(endpoint, session.accessToken, { method });
    return NextResponse.json({ success: true, action }, { status: 200 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to execute playback action" }, { status: 500 });
  }
}
