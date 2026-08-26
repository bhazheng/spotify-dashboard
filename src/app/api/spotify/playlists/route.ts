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
      const data = await spotifyFetch<any>("/me/playlists?limit=50", token);
      const items = Array.isArray(data) ? data : (data?.items || []);
      return NextResponse.json(items, {
        status: 200,
        headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
      });
    } catch (err: any) {
      console.warn("[/api/spotify/playlists] Warning:", err?.message || err);
      return NextResponse.json([], { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json([], { status: 200 });
  }
}
