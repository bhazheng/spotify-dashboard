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
    const requestedLimit = parseInt(searchParams.get("limit") || "50", 10);

    if (requestedLimit <= 50) {
      const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=${requestedLimit}`,
        token
      );
      return NextResponse.json(data?.items || [], {
        status: 200,
        headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
      });
    }

    // If requestedLimit > 50 (e.g. 100), fetch batch 1 (offset=0, limit=50) and batch 2 (offset=49, limit=50)
    const [page1, page2] = await Promise.all([
      spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=50&offset=0`,
        token
      ).catch(() => ({ items: [] })),
      spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=50&offset=49`,
        token
      ).catch(() => ({ items: [] })),
    ]);

    const combined = [...(page1?.items || [])];
    const seenIds = new Set(combined.map((a) => a.id));
    (page2?.items || []).forEach((a) => {
      if (!seenIds.has(a.id)) {
        seenIds.add(a.id);
        combined.push(a);
      }
    });

    return NextResponse.json(combined.slice(0, requestedLimit), {
      status: 200,
      headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
    });
  } catch (error: any) {
    return NextResponse.json([], { status: 200 });
  }
}
