import { NextRequest } from "next/server";
import { spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artist");
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");

    if (!artistName || !accessToken) {
      return RestResponse.badRequest("Missing required 'artist' query parameter or authorization header.");
    }

    const query = encodeURIComponent(`artist:${artistName}`);
    const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
    const artistItem = apiData?.artists?.items?.[0];

    return RestResponse.success(
      {
        imageUrl: artistItem?.images?.[0]?.url,
        genres: artistItem?.genres || [],
        followers: artistItem?.followers?.total,
        popularity: artistItem?.popularity,
        spotifyUri: artistItem?.uri,
      },
      {
        cacheControl: "public, max-age=86400, stale-while-revalidate=604800",
      }
    );
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
