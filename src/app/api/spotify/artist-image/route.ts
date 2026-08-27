import { NextRequest } from "next/server";
import { spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get("id") || searchParams.get("uri");
    const artistName = searchParams.get("artist") || searchParams.get("name");
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");

    if (!accessToken) {
      return RestResponse.unauthorized("Missing authorization bearer token.");
    }

    // 1. Direct 22-character Spotify Artist ID Lookup (e.g. 7Ln80tUS6He07XvHI8qqHH or spotify:artist:7Ln80tUS6He07XvHI8qqHH)
    if (rawId) {
      const cleanId = rawId.replace("spotify:artist:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const artistItem = await spotifyFetch<any>(`/artists/${cleanId}`, accessToken);
          if (artistItem) {
            return RestResponse.success(
              {
                id: artistItem.id,
                name: artistItem.name,
                imageUrl: artistItem.images?.[0]?.url,
                genres: artistItem.genres || [],
                followers: artistItem.followers?.total || 0,
                popularity: artistItem.popularity || 0,
                spotifyUri: artistItem.uri,
              },
              {
                cacheControl: "public, max-age=86400, stale-while-revalidate=604800",
              }
            );
          }
        } catch {
          // fallback to search
        }
      }
    }

    // 2. Fallback Search Query by Artist Name
    if (artistName) {
      const query = encodeURIComponent(`artist:${artistName}`);
      const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
      const artistItem = apiData?.artists?.items?.[0];

      return RestResponse.success(
        {
          id: artistItem?.id,
          name: artistItem?.name || artistName,
          imageUrl: artistItem?.images?.[0]?.url,
          genres: artistItem?.genres || [],
          followers: artistItem?.followers?.total || 0,
          popularity: artistItem?.popularity || 0,
          spotifyUri: artistItem?.uri,
        },
        {
          cacheControl: "public, max-age=86400, stale-while-revalidate=604800",
        }
      );
    }

    return RestResponse.badRequest("Missing required 'id' (or 'uri') or 'artist' parameter.");
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
