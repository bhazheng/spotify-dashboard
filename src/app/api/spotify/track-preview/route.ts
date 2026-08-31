import { NextRequest } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get("id") || searchParams.get("uri");
    const trackName = searchParams.get("track");
    const artistName = searchParams.get("artist");
    const session = await auth();
    const accessToken = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "") || undefined;

    // 1. Direct 22-character Spotify Track ID Point Lookup (e.g. 0JBq4P9Jpp37F1PteCgGL1 or spotify:track:0JBq4P9Jpp37F1PteCgGL1)
    if (rawId) {
      const cleanId = rawId.replace("spotify:track:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const trackObj = await spotifyFetch<any>(`/tracks/${cleanId}`, accessToken);
          if (trackObj) {
            return RestResponse.success(
              {
                id: trackObj.id,
                name: trackObj.name,
                artist: trackObj.artists?.[0]?.name,
                albumId: trackObj.album?.id,
                albumName: trackObj.album?.name,
                albumImageUrl: trackObj.album?.images?.[0]?.url,
                audioPreviewUrl: trackObj.preview_url,
                spotifyUri: trackObj.uri,
                popularity: trackObj.popularity,
                durationMs: trackObj.duration_ms,
              },
              {
                cacheControl: "public, max-age=86400, stale-while-revalidate=604800",
              }
            );
          }
        } catch {
          // fallback to search if ID lookup fails
        }
      }
    }

    // 2. Fallback Search Query by Track Name + Artist Name
    if (trackName && artistName) {
      try {
        const query = encodeURIComponent(`track:${trackName} artist:${artistName}`);
        const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=track&limit=1`, accessToken);
        const found = searchRes?.tracks?.items?.[0];
        if (found) {
          return RestResponse.success(
            {
              id: found?.id,
              name: found?.name || trackName,
              artist: found?.artists?.[0]?.name || artistName,
              albumId: found?.album?.id,
              albumName: found?.album?.name,
              albumImageUrl: found?.album?.images?.[0]?.url,
              audioPreviewUrl: found?.preview_url,
              spotifyUri: found?.uri,
              popularity: found?.popularity,
              durationMs: found?.duration_ms,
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
    if (rawId || (trackName && artistName)) {
      const fallbackId = rawId ? rawId.replace("spotify:track:", "").trim() : null;
      return RestResponse.success(
        {
          id: fallbackId,
          name: trackName || null,
          artist: artistName || null,
          albumId: null,
          albumName: null,
          albumImageUrl: null,
          audioPreviewUrl: null,
          spotifyUri: fallbackId ? `spotify:track:${fallbackId}` : null,
          popularity: 0,
          durationMs: 0,
        },
        {
          cacheControl: "public, max-age=3600, stale-while-revalidate=86400",
        }
      );
    }

    return RestResponse.badRequest("Invalid query. Required 'id' (or 'uri') or ('track' and 'artist') parameters.");
  } catch (error) {
    return RestResponse.success(
      {
        id: null,
        name: null,
        artist: null,
        albumId: null,
        albumName: null,
        albumImageUrl: null,
        audioPreviewUrl: null,
        spotifyUri: null,
        popularity: 0,
        durationMs: 0,
      },
      { status: 200 }
    );
  }
}
