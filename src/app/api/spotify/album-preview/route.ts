import { NextRequest } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get("id") || searchParams.get("uri");
    const albumName = searchParams.get("album") || searchParams.get("name");
    const artistName = searchParams.get("artist");
    const session = await auth();
    const accessToken = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "") || undefined;

    // 1. Direct 22-character Spotify Album ID Lookup (e.g. 4aawyAB9vmqN3uQ7FjRGTy or spotify:album:4aawyAB9vmqN3uQ7FjRGTy)
    if (rawId) {
      const cleanId = rawId.replace("spotify:album:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const albumObj = await spotifyFetch<any>(`/albums/${cleanId}`, accessToken);
          if (albumObj) {
            return RestResponse.success(
              {
                id: albumObj.id,
                name: albumObj.name,
                artist: albumObj.artists?.[0]?.name,
                imageUrl: albumObj.images?.[0]?.url,
                releaseDate: albumObj.release_date,
                totalTracks: albumObj.total_tracks,
                spotifyUri: albumObj.uri,
                genres: albumObj.genres || [],
                popularity: albumObj.popularity,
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

    // 2. Fallback Search Query by Album Name + Artist
    if (albumName) {
      try {
        const query = encodeURIComponent(artistName ? `album:${albumName} artist:${artistName}` : `album:${albumName}`);
        const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=album&limit=1`, accessToken);
        const found = searchRes?.albums?.items?.[0];

        if (found) {
          return RestResponse.success(
            {
              id: found?.id,
              name: found?.name || albumName,
              artist: found?.artists?.[0]?.name || artistName,
              imageUrl: found?.images?.[0]?.url,
              releaseDate: found?.release_date,
              totalTracks: found?.total_tracks,
              spotifyUri: found?.uri,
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
    if (rawId || albumName) {
      const fallbackId = rawId ? rawId.replace("spotify:album:", "").trim() : null;
      return RestResponse.success(
        {
          id: fallbackId,
          name: albumName || null,
          artist: artistName || null,
          imageUrl: null,
          releaseDate: null,
          totalTracks: 0,
          spotifyUri: fallbackId ? `spotify:album:${fallbackId}` : null,
        },
        {
          cacheControl: "public, max-age=3600, stale-while-revalidate=86400",
        }
      );
    }

    return RestResponse.badRequest("Missing required 'id' (or 'uri') or 'album' parameter.");
  } catch (error) {
    return RestResponse.success(
      {
        id: null,
        name: null,
        artist: null,
        imageUrl: null,
        releaseDate: null,
        totalTracks: 0,
        spotifyUri: null,
      },
      { status: 200 }
    );
  }
}
