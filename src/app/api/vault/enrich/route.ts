import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server";
import { spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();

    if (!session?.accessToken) {
      return NextResponse.json(
        { error: "Unauthorized: Please sign in with Spotify", needsAuth: true },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { trackIds }: { trackIds: string[] } = body;

    if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
      return NextResponse.json({ error: "Missing or invalid trackIds array" }, { status: 400 });
    }

    // Slice to maximum 50 tracks per Spotify OpenAPI spec limit
    const cleanIds = trackIds
      .slice(0, 50)
      .map((id) => id.replace("spotify:track:", ""))
      .filter((id) => id.length > 0 && !id.startsWith("local:"))
      .join(",");

    if (!cleanIds) {
      return NextResponse.json({ tracks: [] }, { status: 200 });
    }

    const data = await spotifyFetch<any>(`/tracks?ids=${cleanIds}`, session.accessToken);

    return NextResponse.json(
      { tracks: data?.tracks || [] },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      }
    );
  } catch (error: any) {
    console.error("[POST /api/vault/enrich] Error:", error);
    if (error?.status === 401 || error?.message?.includes("token")) {
      return NextResponse.json(
        { error: "Spotify access token expired. Please refresh your session.", needsAuth: true },
        { status: 401 }
      );
    }
    return NextResponse.json({ error: error.message || "Failed to enrich tracks" }, { status: 500 });
  }
}
