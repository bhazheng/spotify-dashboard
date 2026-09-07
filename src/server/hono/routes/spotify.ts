import { Hono } from "hono";
import { HonoEnv } from "../types";
import { auth, spotifyFetch, RestResponse } from "@/server";

export const spotifyRouter = new Hono<HonoEnv>();

async function getAccessToken(c: any): Promise<string | null> {
  const session = await auth().catch(() => null);
  return (
    session?.accessToken ||
    c.req.header("Authorization")?.replace(/^Bearer\s+/i, "") ||
    null
  );
}

// 1. GET /api/spotify/me
spotifyRouter.get("/api/spotify/me", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) return c.json(null, 200);

    try {
      const data = await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>("/me", token);
      return c.json(data, 200, { "Cache-Control": "private, max-age=120" });
    } catch {
      return c.json(null, 200);
    }
  } catch {
    return c.json(null, 200);
  }
});

// 2. GET /api/spotify/playlists
spotifyRouter.get("/api/spotify/playlists", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) return c.json([], 200);

    try {
      const data = await spotifyFetch<any>("/me/playlists?limit=50", token);
      const items = Array.isArray(data) ? data : data?.items || [];
      return c.json(items, 200, {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      });
    } catch (err: any) {
      console.warn("[/api/spotify/playlists] Warning:", err?.message || err);
      return c.json([], 200);
    }
  } catch {
    return c.json([], 200);
  }
});

// 3. GET /api/spotify/genres
spotifyRouter.get("/api/spotify/genres", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) {
      return c.json({ error: "Missing Spotify OAuth access token." }, 401);
    }

    const timeRange = c.req.query("time_range") || "medium_term";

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

      const totalGenreMentions = Array.from(genreMap.values()).reduce((acc, curr) => acc + curr.count, 0);

      const formattedGenres = Array.from(genreMap.entries())
        .map(([name, stat]) => ({
          name,
          count: stat.count,
          pct: totalGenreMentions > 0 ? Math.round((stat.count / totalGenreMentions) * 100) : 0,
          artists: Array.from(stat.artists).slice(0, 5),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);

      return c.json(
        {
          totalGenres: genreMap.size,
          totalArtistsEvaluated: artists.length,
          genres: formattedGenres,
        },
        200,
        { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" }
      );
    } catch (apiErr: any) {
      return c.json({ error: apiErr.message || "Failed to reach Spotify API" }, apiErr.status || 502);
    }
  } catch (error: any) {
    return c.json({ error: error.message || "Internal Server Error" }, 500);
  }
});

// 4. GET /api/spotify/telemetry
const MATRIX_COLORS = ["#fabd2f", "#8ec07c", "#fe8019", "#b8bb26", "#d3869b", "#83a598", "#fb4934", "#928374"];

spotifyRouter.get("/api/spotify/telemetry", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) {
      return c.json({ error: "Authentication required." }, 401);
    }

    const timeRange = c.req.query("time_range") || "medium_term";

    try {
      const [tracksData, artistsData] = await Promise.all([
        spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(`/me/top/tracks?time_range=${timeRange}&limit=50`, token),
        spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(`/me/top/artists?time_range=${timeRange}&limit=50`, token),
      ]);

      const tracks = tracksData?.items || [];
      const artists = artistsData?.items || [];

      if (tracks.length === 0 && artists.length === 0) {
        return c.json(
          {
            statusCode: 404,
            error: "No Playback History Found",
            message: `Your Spotify account has no recorded listening history for the selected time window: ${timeRange}.`,
          },
          404
        );
      }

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

      return c.json(
        {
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
        },
        200,
        { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" }
      );
    } catch (apiErr: any) {
      return c.json({ error: apiErr.message || "Failed to reach Spotify Web API services." }, apiErr.status || 502);
    }
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 5. GET /api/spotify/top-tracks
spotifyRouter.get("/api/spotify/top-tracks", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) return c.json([], 200);

    const timeRange = c.req.query("time_range") || "medium_term";
    const requestedLimit = parseInt(c.req.query("limit") || "50", 10);

    if (requestedLimit <= 50) {
      const data = await spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
        `/me/top/tracks?time_range=${timeRange}&limit=${requestedLimit}`,
        token
      );
      return c.json(data?.items || [], 200, {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      });
    }

    const [page1, page2] = await Promise.all([
      spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
        `/me/top/tracks?time_range=${timeRange}&limit=50&offset=0`,
        token
      ).catch(() => ({ items: [] })),
      spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
        `/me/top/tracks?time_range=${timeRange}&limit=50&offset=49`,
        token
      ).catch(() => ({ items: [] })),
    ]);

    const combined = [...(page1?.items || [])];
    const seenIds = new Set(combined.map((t) => t.id));
    (page2?.items || []).forEach((t) => {
      if (!seenIds.has(t.id)) {
        seenIds.add(t.id);
        combined.push(t);
      }
    });

    return c.json(combined.slice(0, requestedLimit), 200, {
      "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
    });
  } catch {
    return c.json([], 200);
  }
});

// 6. GET /api/spotify/top-artists
spotifyRouter.get("/api/spotify/top-artists", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) return c.json([], 200);

    const timeRange = c.req.query("time_range") || "medium_term";
    const requestedLimit = parseInt(c.req.query("limit") || "50", 10);

    if (requestedLimit <= 50) {
      const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=${requestedLimit}`,
        token
      );
      return c.json(data?.items || [], 200, {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      });
    }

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

    return c.json(combined.slice(0, requestedLimit), 200, {
      "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
    });
  } catch {
    return c.json([], 200);
  }
});

// 7. GET /api/spotify/recently-played
spotifyRouter.get("/api/spotify/recently-played", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) return c.json([], 200);

    try {
      const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
        "/me/player/recently-played?limit=50",
        token
      );
      return c.json(data?.items || [], 200, {
        "Cache-Control": "private, max-age=15",
      });
    } catch (err: any) {
      console.warn("[/api/spotify/recently-played] Warning:", err?.message || err);
      return c.json([], 200);
    }
  } catch {
    return c.json([], 200);
  }
});

// 8. GET /api/spotify/track-preview
spotifyRouter.get("/api/spotify/track-preview", async (c) => {
  try {
    const rawId = c.req.query("id") || c.req.query("uri");
    const trackName = c.req.query("track");
    const artistName = c.req.query("artist");
    const accessToken = await getAccessToken(c) || undefined;

    if (rawId) {
      const cleanId = rawId.replace("spotify:track:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const trackObj = await spotifyFetch<any>(`/tracks/${cleanId}`, accessToken);
          if (trackObj) {
            return c.json(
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
              200,
              { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
            );
          }
        } catch {}
      }
    }

    if (trackName && artistName) {
      try {
        const query = encodeURIComponent(`track:${trackName} artist:${artistName}`);
        const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=track&limit=1`, accessToken);
        const item = searchRes?.tracks?.items?.[0];
        if (item) {
          return c.json(
            {
              id: item.id,
              name: item.name,
              artist: item.artists?.[0]?.name,
              albumId: item.album?.id,
              albumName: item.album?.name,
              albumImageUrl: item.album?.images?.[0]?.url,
              audioPreviewUrl: item.preview_url,
              spotifyUri: item.uri,
              popularity: item.popularity,
              durationMs: item.duration_ms,
            },
            200,
            { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
          );
        }
      } catch {}
    }

    return c.json(null, 200);
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 9. GET /api/spotify/artist-image
spotifyRouter.get("/api/spotify/artist-image", async (c) => {
  try {
    const rawId = c.req.query("id") || c.req.query("uri");
    const artistName = c.req.query("artist") || c.req.query("name");
    const accessToken = await getAccessToken(c) || undefined;

    if (rawId) {
      const cleanId = rawId.replace("spotify:artist:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const artistItem = await spotifyFetch<any>(`/artists/${cleanId}`, accessToken);
          if (artistItem) {
            return c.json(
              {
                id: artistItem.id,
                name: artistItem.name,
                imageUrl: artistItem.images?.[0]?.url,
                genres: artistItem.genres || [],
                followers: artistItem.followers?.total || 0,
                popularity: artistItem.popularity || 0,
                spotifyUri: artistItem.uri,
              },
              200,
              { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
            );
          }
        } catch {}
      }
    }

    if (artistName) {
      try {
        const query = encodeURIComponent(`artist:${artistName}`);
        const apiData = await spotifyFetch<any>(`/search?q=${query}&type=artist&limit=1`, accessToken);
        const artistItem = apiData?.artists?.items?.[0];
        if (artistItem) {
          return c.json(
            {
              id: artistItem.id,
              name: artistItem.name,
              imageUrl: artistItem.images?.[0]?.url,
              genres: artistItem.genres || [],
              followers: artistItem.followers?.total || 0,
              popularity: artistItem.popularity || 0,
              spotifyUri: artistItem.uri,
            },
            200,
            { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
          );
        }
      } catch {}
    }

    return c.json(null, 200);
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 10. GET /api/spotify/album-preview
spotifyRouter.get("/api/spotify/album-preview", async (c) => {
  try {
    const rawId = c.req.query("id") || c.req.query("uri");
    const albumName = c.req.query("album") || c.req.query("name");
    const artistName = c.req.query("artist");
    const accessToken = await getAccessToken(c) || undefined;

    if (rawId) {
      const cleanId = rawId.replace("spotify:album:", "").trim();
      if (cleanId.length === 22 || !cleanId.startsWith("local:")) {
        try {
          const albumObj = await spotifyFetch<any>(`/albums/${cleanId}`, accessToken);
          if (albumObj) {
            return c.json(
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
              200,
              { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
            );
          }
        } catch {}
      }
    }

    if (albumName) {
      try {
        const query = encodeURIComponent(artistName ? `album:${albumName} artist:${artistName}` : `album:${albumName}`);
        const searchRes = await spotifyFetch<any>(`/search?q=${query}&type=album&limit=1`, accessToken);
        const found = searchRes?.albums?.items?.[0];
        if (found) {
          return c.json(
            {
              id: found.id,
              name: found.name,
              artist: found.artists?.[0]?.name,
              imageUrl: found.images?.[0]?.url,
              releaseDate: found.release_date,
              totalTracks: found.total_tracks,
              spotifyUri: found.uri,
              genres: [],
              popularity: found.popularity,
            },
            200,
            { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
          );
        }
      } catch {}
    }

    return c.json(null, 200);
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 11. GET & POST /api/spotify/player
spotifyRouter.get("/api/spotify/player", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) {
      return c.json({ is_playing: false, item: null }, 200);
    }

    try {
      const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>("/me/player", token);
      return c.json(data || { is_playing: false, item: null }, 200, {
        "Cache-Control": "private, no-cache",
      });
    } catch {
      return c.json({ is_playing: false, item: null }, 200);
    }
  } catch {
    return c.json({ is_playing: false, item: null }, 200);
  }
});

spotifyRouter.post("/api/spotify/player", async (c) => {
  try {
    const token = await getAccessToken(c);
    if (!token) {
      return c.json({ success: false, message: "Authentication required" }, 200);
    }

    const body = await c.req.json().catch(() => ({}));
    const { action }: { action?: "play" | "pause" | "next" | "previous" } = body;

    if (!action) {
      return c.json({ success: false, message: "Missing action" }, 200);
    }

    let endpoint = "/me/player/play";
    let method = "PUT";

    if (action === "pause") {
      endpoint = "/me/player/pause";
      method = "PUT";
    } else if (action === "next") {
      endpoint = "/me/player/next";
      method = "POST";
    } else if (action === "previous") {
      endpoint = "/me/player/previous";
      method = "POST";
    }

    try {
      await spotifyFetch(endpoint, token, { method });
      return c.json({ success: true, action }, 200);
    } catch {
      return c.json({ success: false, message: "No active playback device found" }, 200);
    }
  } catch {
    return c.json({ success: false, message: "Internal server error" }, 200);
  }
});
