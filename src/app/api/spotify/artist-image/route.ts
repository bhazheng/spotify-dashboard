import { NextRequest, NextResponse } from "next/server";
import { spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artist");
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");

    if (!artistName || !accessToken) {
      return NextResponse.json({ error: "Missing artist or accessToken" }, { status: 400 });
    }

    const query = encodeURIComponent(`artist:${artistName}`);
    const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
    const artistItem = apiData?.artists?.items?.[0];

    return NextResponse.json({
      imageUrl: artistItem?.images?.[0]?.url,
      genres: artistItem?.genres || [],
      followers: artistItem?.followers?.total,
      popularity: artistItem?.popularity,
      spotifyUri: artistItem?.uri,
    }, {
      status: 200,
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch artist details" }, { status: 500 });
  }
}
