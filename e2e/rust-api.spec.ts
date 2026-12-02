import { test, expect, type APIRequestContext } from '@playwright/test';

const TEST_USER_ID = '__e2e_test__';

const SYNTHETIC_CATALOG = {
  artists: [
    { name: 'Radiohead' },
    { name: 'Kendrick Lamar' },
    { name: 'Arctic Monkeys' },
    { name: 'Fatigued Artist' },
  ],
  albums: [
    { id: 'OK Computer:::Radiohead', name: 'OK Computer', artist: 'Radiohead' },
    { id: 'DAMN.:::Kendrick Lamar', name: 'DAMN.', artist: 'Kendrick Lamar' },
    {
      id: 'Favourite Worst Nightmare:::Arctic Monkeys',
      name: 'Favourite Worst Nightmare',
      artist: 'Arctic Monkeys',
    },
    { id: 'Skip Album:::Fatigued Artist', name: 'Skip Album', artist: 'Fatigued Artist' },
  ],
};

function buildSyntheticPlays() {
  const plays: Array<Record<string, unknown>> = [];

  // 2023-01 to 2023-06: Radiohead obsession (triggers anomaly rediscovery, markov transitions, lifecycle)
  for (let m = 1; m <= 6; m++) {
    for (let d = 1; d <= 4; d++) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const base = Date.parse(`2023-${mm}-${dd}T16:00:00.000Z`);
      plays.push({
        ts: base,
        ms_played: 210_000,
        master_metadata_track_name: 'Paranoid Android',
        master_metadata_album_artist_name: 'Radiohead',
        master_metadata_album_album_name: 'OK Computer',
        reason_start: 'clickrow',
        reason_end: 'trackdone',
        platform: 'macOS',
        spotify_track_uri: 'spotify:track:radiohead1',
      });
      plays.push({
        ts: base + 220_000,
        ms_played: 200_000,
        master_metadata_track_name: 'Karma Police',
        master_metadata_album_artist_name: 'Radiohead',
        master_metadata_album_album_name: 'OK Computer',
        reason_start: 'trackdone',
        reason_end: 'trackdone',
        platform: 'macOS',
        spotify_track_uri: 'spotify:track:radiohead2',
      });
    }
  }

  // 2023-07: Consecutive 5-day streak + marathon session
  for (let d = 10; d <= 14; d++) {
    let cursor = Date.parse(`2023-07-${d}T14:00:00.000Z`);
    const count = d === 10 ? 18 : 4;
    for (let i = 0; i < count; i++) {
      const isKdot = i % 2 === 0;
      plays.push({
        ts: cursor,
        ms_played: 215_000,
        master_metadata_track_name: isKdot ? 'HUMBLE.' : '505',
        master_metadata_album_artist_name: isKdot ? 'Kendrick Lamar' : 'Arctic Monkeys',
        master_metadata_album_album_name: isKdot ? 'DAMN.' : 'Favourite Worst Nightmare',
        reason_start: 'trackdone',
        reason_end: 'trackdone',
        platform: 'iOS',
        spotify_track_uri: isKdot ? 'spotify:track:kdot1' : 'spotify:track:am1',
      });
      cursor += 225_000;
    }
  }

  // 2024-02 to 2024-05: Recent era with completions and skips
  for (let m = 2; m <= 5; m++) {
    for (let d = 1; d <= 5; d++) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const base = Date.parse(`2024-${mm}-${dd}T23:00:00.000Z`);
      plays.push({
        ts: base,
        ms_played: 195_000,
        master_metadata_track_name: '505',
        master_metadata_album_artist_name: 'Arctic Monkeys',
        master_metadata_album_album_name: 'Favourite Worst Nightmare',
        reason_start: 'clickrow',
        reason_end: 'trackdone',
        platform: 'Windows',
        spotify_track_uri: 'spotify:track:am1',
      });
      plays.push({
        ts: base + 210_000,
        ms_played: 12_000,
        master_metadata_track_name: 'Skipped Song',
        master_metadata_album_artist_name: 'Fatigued Artist',
        master_metadata_album_album_name: 'Skip Album',
        reason_start: 'fwdbtn',
        reason_end: 'fwdbtn',
        platform: 'Android',
        spotify_track_uri: 'spotify:track:skip1',
      });
    }
  }

  return plays;
}

async function cleanupTestPlays(request: APIRequestContext) {
  const res = await request.delete(`/api/vault/plays?userId=${encodeURIComponent(TEST_USER_ID)}`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.success).toBe(true);
}

test.describe.serial('Rust Workers-RS API Suite', () => {
  test.beforeAll(async ({ request }) => {
    await cleanupTestPlays(request);
  });

  test.afterAll(async ({ request }) => {
    await cleanupTestPlays(request);
  });

  test('GET /api/health returns Rust workers-rs status', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.framework).toBe('Rust workers-rs');
    expect(typeof json.timestamp).toBe('string');
  });

  test('GET /api/auth/session returns unauthenticated session payload', async ({ request }) => {
    const res = await request.get('/api/auth/session');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.authenticated).toBe(false);
    expect(json.user).toBeNull();
    expect(json.accessToken).toBeNull();
  });

  test('GET /api/vault/health reports D1 connectivity and Rust standard', async ({ request }) => {
    const res = await request.get('/api/vault/health');
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.standard).toBe('rust/workers-rs-d1');
    expect(json.cloudAvailable).toBe(true);
    expect(json.d1Database).toBe('connected');
  });

  test('POST /api/vault/catalog-sync and /api/vault/batch-ingest seed synthetic dataset', async ({
    request,
  }) => {
    const syncRes = await request.post('/api/vault/catalog-sync', {
      data: SYNTHETIC_CATALOG,
    });
    expect(syncRes.status()).toBe(200);
    const syncJson = await syncRes.json();
    expect(syncJson.success).toBe(true);
    expect(syncJson.syncedArtists).toBe(SYNTHETIC_CATALOG.artists.length);
    expect(syncJson.syncedAlbums).toBe(SYNTHETIC_CATALOG.albums.length);

    const syntheticPlays = buildSyntheticPlays();
    const ingestRes = await request.post('/api/vault/batch-ingest', {
      data: {
        userId: TEST_USER_ID,
        records: syntheticPlays,
      },
    });
    expect(ingestRes.status()).toBe(200);
    const ingestJson = await ingestRes.json();
    expect(ingestJson.success).toBe(true);
    expect(ingestJson.processed).toBe(syntheticPlays.length);
    expect(ingestJson.userId).toBe(TEST_USER_ID);
  });

  test('GET /api/vault/stats, /top-artists, and /top-tracks return aggregated metrics', async ({
    request,
  }) => {
    const statsRes = await request.get(`/api/vault/stats?userId=${TEST_USER_ID}`);
    expect(statsRes.status()).toBe(200);
    const stats = await statsRes.json();
    expect(stats.totalPlays).toBeGreaterThan(0);
    expect(stats.totalMsPlayed).toBeGreaterThan(0);
    expect(stats.isDataInDatabase).toBe(true);
    expect(stats.userId).toBe(TEST_USER_ID);
    expect(stats.source).toBe('d1-rust-native');

    const artistsRes = await request.get(
      `/api/vault/top-artists?userId=${TEST_USER_ID}&sortBy=ms&limit=10`
    );
    expect(artistsRes.status()).toBe(200);
    const artists = await artistsRes.json();
    expect(Array.isArray(artists)).toBe(true);
    expect(artists.length).toBeGreaterThan(0);
    expect(artists.some((a: { name: string }) => a.name === 'Radiohead')).toBe(true);

    const tracksRes = await request.get(
      `/api/vault/top-tracks?userId=${TEST_USER_ID}&sortBy=plays&limit=10`
    );
    expect(tracksRes.status()).toBe(200);
    const tracks = await tracksRes.json();
    expect(Array.isArray(tracks)).toBe(true);
    expect(tracks.length).toBeGreaterThan(0);
    expect(tracks.some((t: { name: string }) => t.name === 'Paranoid Android')).toBe(true);
  });

  test('GET /api/vault/analytics/:chart returns valid data for all 9 charts', async ({
    request,
  }) => {
    const charts = [
      'velocity',
      'calendar',
      'duration',
      'sessions',
      'discovery',
      'golden-hour',
      'behavior',
      'albums',
      'genres',
    ] as const;

    const results: Record<string, unknown> = {};
    for (const chart of charts) {
      const res = await request.get(
        `/api/vault/analytics/${chart}?userId=${TEST_USER_ID}&start=0&end=0&tzOffset=0`
      );
      expect(res.status(), `chart ${chart} status`).toBe(200);
      const data = await res.json();
      expect(data, `chart ${chart} payload`).not.toBeNull();
      results[chart] = data;
    }

    expect(Array.isArray(results['velocity'])).toBe(true);
    expect((results['velocity'] as unknown[]).length).toBeGreaterThan(0);

    const calendar = results['calendar'] as { daysArray: unknown[] };
    expect(Array.isArray(calendar.daysArray)).toBe(true);
    expect(calendar.daysArray.length).toBeGreaterThan(0);

    const duration = results['duration'] as { chartData: unknown[] };
    expect(Array.isArray(duration.chartData)).toBe(true);
    expect(duration.chartData.length).toBe(6);

    const sessions = results['sessions'] as { totalSessions: number };
    expect(sessions.totalSessions).toBeGreaterThan(0);

    const discovery = results['discovery'] as { totalNewTracks: number };
    expect(discovery.totalNewTracks).toBeGreaterThan(0);

    const goldenHour = results['golden-hour'] as { radarData: unknown[] };
    expect(Array.isArray(goldenHour.radarData)).toBe(true);
    expect(goldenHour.radarData.length).toBe(24);

    const behavior = results['behavior'] as { reasonData: unknown[]; platformData: unknown[] };
    expect(Array.isArray(behavior.reasonData)).toBe(true);
    expect(behavior.reasonData.length).toBeGreaterThan(0);
    expect(Array.isArray(behavior.platformData)).toBe(true);
    expect(behavior.platformData.length).toBeGreaterThan(0);

    expect(Array.isArray(results['albums'])).toBe(true);
    expect((results['albums'] as unknown[]).length).toBeGreaterThan(0);

    const genres = results['genres'] as { genresList: unknown[] };
    expect(Array.isArray(genres.genresList)).toBe(true);
  });

  test('GET /api/vault/ml?model=... returns valid output for all 9 ML models', async ({
    request,
  }) => {
    const models = [
      'kmeans',
      'markov',
      'skip',
      'taste',
      'obsession',
      'anomaly',
      'migration',
      'personality',
      'capsule',
    ] as const;

    const outputs: Record<string, unknown> = {};
    for (const model of models) {
      const extra =
        model === 'markov'
          ? `&seedTrack=${encodeURIComponent('Paranoid Android:::Radiohead')}`
          : model === 'capsule'
            ? '&targetPeriod=2023'
            : model === 'kmeans'
              ? '&k=3'
              : '';
      const res = await request.get(`/api/vault/ml?userId=${TEST_USER_ID}&model=${model}${extra}`);
      expect(res.status(), `ml model ${model} status`).toBe(200);
      const data = await res.json();
      expect(data, `ml model ${model} payload`).not.toBeNull();
      outputs[model] = data;
    }

    const kmeans = outputs['kmeans'] as { totalAnalyzed: number; clusters: unknown[] };
    expect(kmeans.totalAnalyzed).toBeGreaterThan(0);
    expect(kmeans.clusters.length).toBeGreaterThan(0);

    const markov = outputs['markov'] as { summary: { totalTransitions: number } };
    expect(markov.summary.totalTransitions).toBeGreaterThan(0);

    const skip = outputs['skip'] as { totalAnalyzed: number; topSkippedArtists: unknown[] };
    expect(skip.totalAnalyzed).toBeGreaterThan(0);
    expect(Array.isArray(skip.topSkippedArtists)).toBe(true);

    const taste = outputs['taste'] as { nodes: unknown[]; yearEras: unknown[] };
    expect(Array.isArray(taste.nodes)).toBe(true);
    expect(taste.nodes.length).toBeGreaterThan(0);
    expect(taste.yearEras.length).toBeGreaterThanOrEqual(2);

    expect(Array.isArray(outputs['obsession'])).toBe(true);
    expect((outputs['obsession'] as unknown[]).length).toBeGreaterThan(0);

    expect(Array.isArray(outputs['anomaly'])).toBe(true);
    expect(Array.isArray(outputs['migration'])).toBe(true);
    expect((outputs['migration'] as unknown[]).length).toBeGreaterThanOrEqual(2);

    const personality = outputs['personality'] as {
      archetypeTitle: string;
      dimensions: unknown[];
    };
    expect(personality.archetypeTitle.length).toBeGreaterThan(0);
    expect(personality.dimensions.length).toBeGreaterThan(0);

    const capsule = outputs['capsule'] as { totalStreams: number; capsuleTracks: unknown[] };
    expect(capsule.totalStreams).toBeGreaterThan(0);
    expect(capsule.capsuleTracks.length).toBeGreaterThan(0);
  });

  test('Deep-dive endpoints (track, album, artist) return full entity telemetry', async ({
    request,
  }) => {
    const trackRes = await request.get(
      `/api/vault/track-dive?userId=${TEST_USER_ID}&trackName=${encodeURIComponent(
        'Paranoid Android'
      )}&artistName=${encodeURIComponent('Radiohead')}`
    );
    expect(trackRes.status()).toBe(200);
    const track = await trackRes.json();
    expect(track.name).toBe('Paranoid Android');
    expect(track.artist).toBe('Radiohead');
    expect(track.totalPlays).toBeGreaterThan(0);
    expect(Array.isArray(track.progressionTimeline)).toBe(true);

    const albumRes = await request.get(
      `/api/vault/album-dive?userId=${TEST_USER_ID}&albumName=${encodeURIComponent(
        'OK Computer'
      )}&artistName=${encodeURIComponent('Radiohead')}`
    );
    expect(albumRes.status()).toBe(200);
    const album = await albumRes.json();
    expect(album.name).toBe('OK Computer');
    expect(album.artist).toBe('Radiohead');
    expect(album.totalPlays).toBeGreaterThan(0);
    expect(Array.isArray(album.tracklist)).toBe(true);
    expect(album.tracklist.length).toBeGreaterThan(0);

    const artistRes = await request.get(
      `/api/vault/artist-dive?userId=${TEST_USER_ID}&artistName=${encodeURIComponent('Radiohead')}`
    );
    expect(artistRes.status()).toBe(200);
    const artist = await artistRes.json();
    expect(artist.name).toBe('Radiohead');
    expect(artist.totalPlays).toBeGreaterThan(0);
    expect(Array.isArray(artist.topTracks)).toBe(true);
    expect(artist.topTracks.length).toBeGreaterThan(0);
    expect(Array.isArray(artist.topAlbums)).toBe(true);
  });

  test('DELETE /api/vault/plays clears isolated test user data cleanly', async ({ request }) => {
    await cleanupTestPlays(request);

    const playsRes = await request.get(`/api/vault/plays?userId=${TEST_USER_ID}`);
    expect(playsRes.status()).toBe(200);
    const remaining = await playsRes.json();
    expect(remaining).toEqual([]);
  });
});
