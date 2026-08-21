import { NextRequest, NextResponse } from "next/server";
import { spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const trackName = searchParams.get("track");
    const artistName = searchParams.get("artist");
    const trackId = searchParams.get("id");
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");

    if (!accessToken) {
      return NextResponse.json({ error: "Missing accessToken" }, { status: 400 });
    }

    if (trackId && trackId.startsWith("spotify:track:")) {
      const id = trackId.replace("spotify:track:", "");
      const trackObj = await spotifyFetch<any>(`/tracks/${id}`, accessToken);
      return NextResponse.json({
        albumName: trackObj?.album?.name,
        albumImageUrl: trackObj?.album?.images?.[0]?.url,
        audioPreviewUrl: trackObj?.preview_url,
        spotifyUri: trackObj?.uri,
      }, {
        status: 200,
        headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
      });
    }

    if (trackName && artistName) {
      const query = encodeURIComponent(`track:${trackName} artist:${artistName}`);
      const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=track&limit=1`, accessToken);
      const found = searchRes?.tracks?.items?.[0];
      return NextResponse.json({
        albumName: found?.album?.name,
        albumImageUrl: found?.album?.images?.[0]?.url,
        audioPreviewUrl: found?.preview_url,
        spotifyUri: found?.uri,
      }, {
        status: 200,
        headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
      });
    }

    return NextResponse.json({ error: "Invalid track parameters" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch track details" }, { status: 500 });
  }
}
