import { NextRequest } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();

    if (!session?.accessToken) {
      return RestResponse.unauthorized();
    }

    const body = await req.json();
    const { trackIds }: { trackIds: string[] } = body;

    if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
      return RestResponse.badRequest("Missing or invalid trackIds array.");
    }

    // Slice to maximum 50 tracks per Spotify OpenAPI spec limit
    const cleanIds = trackIds
      .slice(0, 50)
      .map((id) => id.replace("spotify:track:", ""))
      .filter((id) => id.length > 0 && !id.startsWith("local:"))
      .join(",");

    if (!cleanIds) {
      return RestResponse.success({ tracks: [] });
    }

    const data = await spotifyFetch<any>(`/tracks?ids=${cleanIds}`, session.accessToken);

    return RestResponse.success(
      { tracks: data?.tracks || [] },
      {
        cacheControl: "public, max-age=86400, stale-while-revalidate=604800",
      }
    );
  } catch (error: any) {
    console.error("[POST /api/vault/enrich] Error:", error);
    if (error?.status === 401 || error?.message?.includes("token")) {
      return RestResponse.unauthorized("Spotify access token expired. Please refresh session.");
    }
    return RestResponse.serverError(error);
  }
}
