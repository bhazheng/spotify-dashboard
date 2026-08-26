import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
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
      // 204 No Content or 404 from Spotify means no active playback device is currently active
      if (err?.status === 204 || err?.status === 404) {
        return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
      }
      return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json({ is_playing: false, item: null }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return RestResponse.unauthorized();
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

    try {
      await spotifyFetch(endpoint, session.accessToken, { method });
      return NextResponse.json({ success: true, action }, { status: 200 });
    } catch (err: any) {
      // If no active device is found to control
      return NextResponse.json({ success: false, message: "No active playback device found" }, { status: 200 });
    }
  } catch (error: any) {
    return RestResponse.serverError(error);
  }
}
