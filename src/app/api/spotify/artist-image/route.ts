import { NextRequest } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get("id") || searchParams.get("uri");
    const artistName = searchParams.get("artist") || searchParams.get("name");
    const session = await auth();
    const accessToken = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "") || undefined;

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
      try {
        const query = encodeURIComponent(`artist:${artistName}`);
        const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
        const artistItem = apiData?.artists?.items?.[0];

        if (artistItem) {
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
      } catch {
        // graceful fallback below
      }
    }

    // 3. Graceful Fallback if Spotify API is unreachable or item not found
    if (rawId || artistName) {
      const fallbackId = rawId ? rawId.replace("spotify:artist:", "").trim() : null;
      return RestResponse.success(
        {
          id: fallbackId,
          name: artistName || null,
          imageUrl: null,
          genres: [],
          followers: 0,
          popularity: 0,
          spotifyUri: fallbackId ? `spotify:artist:${fallbackId}` : null,
        },
        {
          cacheControl: "public, max-age=3600, stale-while-revalidate=86400",
        }
      );
    }

    return RestResponse.badRequest("Missing required 'id' (or 'uri') or 'artist' parameter.");
  } catch (error) {
    return RestResponse.success(
      {
        id: null,
        name: null,
        imageUrl: null,
        genres: [],
        followers: 0,
        popularity: 0,
        spotifyUri: null,
      },
      { status: 200 }
    );
  }
}
