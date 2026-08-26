import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const dynamic = "force-dynamic";

export interface ServerLiveTelemetryResult {
  radarData: Array<{ subject: string; value: number; fullMark: number }>;
  dominantVector: { subject: string; value: number } | null;
  acousticDNA: {
    energyScore: number;
    danceabilityScore: number;
    valenceScore: number;
    acousticnessScore: number;
    popularityScore: number;
    durationScore: number;
  };
  matrix: {
    chartData: Array<{ name: string; popularity: number; followers: number; color: string }>;
    topMainstream: { name: string; popularity: number; followers: number } | null;
    topUnderground: { name: string; popularity: number; followers: number } | null;
    avgPopularity: number;
  };
}

const MATRIX_COLORS = [
  "#fabd2f",
  "#8ec07c",
  "#fe8019",
  "#b8bb26",
  "#d3869b",
  "#83a598",
  "#fb4934",
  "#928374",
];

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const token = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return RestResponse.unauthorized("Authentication required. Please sign in with Spotify to compute live telemetry.");
    }

    const { searchParams } = new URL(req.url);
    const timeRange = searchParams.get("time_range") || "medium_term";

    try {
      // 1. Fetch Top Tracks & Top Artists in parallel on the server
      const [tracksData, artistsData] = await Promise.all([
        spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(`/me/top/tracks?time_range=${timeRange}&limit=50`, token),
        spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(`/me/top/artists?time_range=${timeRange}&limit=50`, token),
      ]);

      const tracks = tracksData?.items || [];
      const artists = artistsData?.items || [];

      if (tracks.length === 0 && artists.length === 0) {
        return NextResponse.json(
          {
            statusCode: 404,
            error: "No Playback History Found",
            message: `Your Spotify account has no recorded listening history for the selected time window: ${timeRange}. Stream a few songs on Spotify first.`,
            endpoint: `/api/spotify/telemetry?time_range=${timeRange}`,
            timestamp: new Date().toISOString(),
          },
          { status: 404 }
        );
      }

      // 2. Server-Side Acoustic Vector Computation
      const avgTrackPop = tracks.length > 0 ? tracks.reduce((acc, t) => acc + (t.popularity || 50), 0) / tracks.length : 50;
      const avgArtistPop = artists.length > 0 ? artists.reduce((acc, a) => acc + (a.popularity || 50), 0) / artists.length : 50;
      const popularityScore = Math.round((avgTrackPop + avgArtistPop) / 2);

      const avgDurationMs = tracks.length > 0 ? tracks.reduce((acc, t) => acc + t.duration_ms, 0) / tracks.length : 210000;
      const durationScore = Math.min(100, Math.max(30, Math.round((avgDurationMs / 240000) * 80)));

      let electronicCount = 0;
      let rockCount = 0;
      let indieCount = 0;
      let hiphopCount = 0;
      let popCount = 0;
      let acousticCount = 0;

      artists.forEach((a) => {
        if (a && a.genres && Array.isArray(a.genres)) {
          const gStr = a.genres.join(" ").toLowerCase();
          if (gStr.includes("dance") || gStr.includes("electronic") || gStr.includes("house") || gStr.includes("edm")) electronicCount++;
          if (gStr.includes("rock") || gStr.includes("metal") || gStr.includes("punk")) rockCount++;
          if (gStr.includes("indie") || gStr.includes("folk") || gStr.includes("bedroom")) indieCount++;
          if (gStr.includes("rap") || gStr.includes("hip hop") || gStr.includes("trap")) hiphopCount++;
          if (gStr.includes("pop") || gStr.includes("k-pop")) popCount++;
          if (gStr.includes("acoustic") || gStr.includes("classical") || gStr.includes("jazz") || gStr.includes("ambient")) acousticCount++;
        }
      });

      const totalArtists = Math.max(1, artists.length);
      const energyScore = Math.min(95, Math.max(35, Math.round(((rockCount * 1.5 + electronicCount * 1.8 + hiphopCount * 1.2 + popCount) / (totalArtists * 1.5)) * 100)));
      const danceabilityScore = Math.min(95, Math.max(30, Math.round(((hiphopCount * 1.6 + electronicCount * 1.8 + popCount * 1.3) / (totalArtists * 1.5)) * 100)));
      const valenceScore = Math.min(90, Math.max(35, Math.round(((popCount * 1.4 + electronicCount * 1.2 + indieCount * 0.8) / totalArtists) * 100)));
      const acousticnessScore = Math.min(95, Math.max(25, Math.round(((acousticCount * 2 + indieCount * 1.3) / (totalArtists * 1.2)) * 100)));
      const lyricDensityScore = Math.min(95, Math.max(30, Math.round(((hiphopCount * 1.8 + indieCount * 1.2 + popCount) / (totalArtists * 1.4)) * 100)));

      const radarData = [
        { subject: "Energy", value: energyScore, fullMark: 100 },
        { subject: "Danceability", value: danceabilityScore, fullMark: 100 },
        { subject: "Valence (Positivity)", value: valenceScore, fullMark: 100 },
        { subject: "Acousticness", value: acousticnessScore, fullMark: 100 },
        { subject: "Lyric Density", value: lyricDensityScore, fullMark: 100 },
        { subject: "Mainstream Ratio", value: popularityScore, fullMark: 100 },
      ];

      const sortedRadar = [...radarData].sort((a, b) => b.value - a.value);
      const dominantVector = sortedRadar[0] || null;

      // 3. Server-Side Mainstream vs Obscurity Matrix
      const sortedByPop = [...artists].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      const topMainstream = sortedByPop[0] ? { name: sortedByPop[0].name, popularity: sortedByPop[0].popularity || 0, followers: sortedByPop[0].followers?.total || 0 } : null;
      const topUnderground = sortedByPop[sortedByPop.length - 1] ? { name: sortedByPop[sortedByPop.length - 1].name, popularity: sortedByPop[sortedByPop.length - 1].popularity || 0, followers: sortedByPop[sortedByPop.length - 1].followers?.total || 0 } : null;
      const avgPopularity = artists.length > 0 ? Math.round(artists.reduce((acc, a) => acc + (a.popularity || 0), 0) / artists.length) : 50;

      const chartData = artists.slice(0, 10).map((a, idx) => ({
        name: a.name,
        popularity: a.popularity || 0,
        followers: a.followers?.total || 0,
        color: MATRIX_COLORS[idx % MATRIX_COLORS.length],
      }));

      const result: ServerLiveTelemetryResult = {
        radarData,
        dominantVector,
        acousticDNA: {
          energyScore,
          danceabilityScore,
          valenceScore,
          acousticnessScore,
          popularityScore,
          durationScore,
        },
        matrix: {
          chartData,
          topMainstream,
          topUnderground,
          avgPopularity,
        },
      };

      return RestResponse.success(result, { cacheControl: "private, max-age=60, stale-while-revalidate=300" });
    } catch (apiErr: any) {
      return NextResponse.json(
        {
          statusCode: apiErr.status || 502,
          error: "Spotify API Communication Error",
          message: apiErr.message || "Failed to reach Spotify Web API services.",
          endpoint: `/api/spotify/telemetry?time_range=${timeRange}`,
          timestamp: new Date().toISOString(),
        },
        { status: apiErr.status || 502 }
      );
    }
  } catch (error: any) {
    return RestResponse.serverError(error);
  }
}
