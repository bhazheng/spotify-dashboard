import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export interface ServerGenreItem {
  name: string;
  count: number;
  pct: number;
  artists: string[];
}

export interface ServerGenresResult {
  totalGenres: number;
  totalArtistsEvaluated: number;
  genres: ServerGenreItem[];
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const token = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return RestResponse.unauthorized("Missing Spotify OAuth access token. Please authenticate with Spotify.");
    }

    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get("time_range") || "medium_term";

    try {
      const artistsData = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=50`,
        token
      );

      const artists = artistsData?.items || [];
      const genreMap = new Map<string, { count: number; artists: Set<string> }>();

      artists.forEach((artist) => {
        if (artist && artist.genres && Array.isArray(artist.genres)) {
          artist.genres.forEach((genre) => {
            const normalized = genre.toLowerCase().trim();
            if (!genreMap.has(normalized)) {
              genreMap.set(normalized, { count: 0, artists: new Set() });
            }
            const entry = genreMap.get(normalized)!;
            entry.count += 1;
            entry.artists.add(artist.name);
          });
        }
      });

      const totalOccurrences = Array.from(genreMap.values()).reduce((sum, g) => sum + g.count, 0) || 1;

      const sortedGenres: ServerGenreItem[] = Array.from(genreMap.entries())
        .map(([name, data]) => ({
          name,
          count: data.count,
          pct: Math.round((data.count / totalOccurrences) * 100),
          artists: Array.from(data.artists).slice(0, 5),
        }))
        .sort((a, b) => b.count - a.count);

      const result: ServerGenresResult = {
        totalGenres: genreMap.size,
        totalArtistsEvaluated: artists.length,
        genres: sortedGenres,
      };

      return RestResponse.success(result, { cacheControl: "private, max-age=120, stale-while-revalidate=600" });
    } catch (apiErr: any) {
      return NextResponse.json(
        {
          statusCode: apiErr.status || 502,
          error: "Spotify Web API Error",
          message: apiErr.message || "Failed to fetch top artists genre catalog from Spotify API.",
          endpoint: `/v1/me/top/artists?time_range=${timeRange}`,
          timestamp: new Date().toISOString(),
        },
        { status: apiErr.status || 502 }
      );
    }
  } catch (error: any) {
    return RestResponse.serverError(error);
  }
}
