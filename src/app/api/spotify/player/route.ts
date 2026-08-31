import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth().catch(() => null);
    if (!session?.accessToken) {
      return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
    }

    try {
      const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>("/me/player", session.accessToken);
      return NextResponse.json(data || { is_playing: false, item: null }, {
        status: 200,
        headers: { "Cache-Control": "private, no-cache" },
      });
    } catch (err: any) {
      return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    if (!session?.accessToken) {
      return NextResponse.json({ success: false, message: "Authentication required" }, { status: 200 });
    }

    const body = await req.json().catch(() => ({}));
    const { action }: { action?: "play" | "pause" | "next" | "previous" } = body;

    if (!action) {
      return NextResponse.json({ success: false, message: "Missing action" }, { status: 200 });
    }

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

    try {
      await spotifyFetch(endpoint, session.accessToken, { method });
      return NextResponse.json({ success: true, action }, { status: 200 });
    } catch (err: any) {
      return NextResponse.json({ success: false, message: "No active playback device found" }, { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json({ success: false, message: "Playback request failed" }, { status: 200 });
  }
}
