# Machine Learning Intelligence Suite (`spotify-vault-compute`)

> **Complete technical reference for all 9 pure-Rust behavioral & statistical ML models running on Cloudflare Workers (WASM) over the user's full Lifetime Audio Vault.**

---

## 1. Execution Pipeline & Shared Contracts

All ML models live in [`backend-rs/crates/compute/src/ml/`](../backend-rs/crates/compute/src/ml/mod.rs), are bridged into the Rust Worker via [`backend-rs/src/compute_bridge.rs`](../backend-rs/src/compute_bridge.rs), and are served through a single cached HTTP endpoint:

```text
GET /api/vault/ml?model=<id>&userId=<uid>&start=<ms>&end=<ms>&tzOffset=<min>&params=<json>
```

### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `model` | `string` | Yes | Canonical model ID or alias (see summary table below). |
| `userId` | `string` | No | Falls back to authenticated `sv_session` user ID. |
| `start`, `end` | `i64` (epoch ms) | No | Optional date-range filter (`0` or omitted = full all-time history). |
| `tzOffset` | `i32` (minutes) | No | JS `Date.getTimezoneOffset()` convention (`-420` = `UTC+7`). Applied to time-of-day models (`personality`, `kmeans`, `skip`). |
| `k` | `usize` | No | Cluster count for `kmeans` (clamped `1..=6`, default `4`). |
| `seedTrack` | `string` | No | Seed track key (`TrackName:::ArtistName`) for `markov`. |
| `params` | JSON string | No | Optional JSON bag supporting `{ k, seedTrack, tzOffset, targetPeriod }`. |

### 4-Tier Caching & Full-History Loading
1. **L1 Hot Isolate Memory:** `load_plays_batched(&db, &user_id, None)` loads the user's complete play history in `10,000`-row chunks (`D1_PLAY_CHUNK_SIZE = 10_000`) with cooperative event-loop yielding and caches it in `ISOLATE_PLAYS_CACHE` (15-minute TTL).
2. **L2 Edge CDN Cache:** Canonical URL responses cached via `Cache::default()` (`max-age=86400`, `stale-while-revalidate=604800`).
3. **L3 Cloudflare R2 Read-Through:** All-time default outputs are persisted under `models-v2/${userId}/${model}.json` (or `models-v2/${userId}/${model}_tz${tzOffset}.json` for timezone-sensitive models) and served with `X-Model-Cache: HIT-R2`.
4. **Client Memory Cache:** [`BehavioralAiHub.svelte`](../frontend-svelte/src/lib/components/ml/BehavioralAiHub.svelte) deduplicates in-flight requests and caches per `(userId, model, dateRange, tzOffset, params)` while gating rendering behind `activeDataModel === selectedModel`.

---

## 2. Model Summary Matrix

| # | Model Name | Canonical ID (Aliases) | Rust Source | Frontend Component | Algorithm / Method | TZ-Aware |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| 1 | **Musical Personality & Archetype** | `personality` (`personality-profiler`) | [`personality_profiler.rs`](../backend-rs/crates/compute/src/ml/personality_profiler.rs) | [`MusicalArchetypeProfiler.svelte`](../frontend-svelte/src/lib/components/ml/MusicalArchetypeProfiler.svelte) | 4-axis behavioral profiler + 30-min session segmentation | Yes |
| 2 | **Artist Similarity Graph** | `similarity` (`artist-similarity`) | [`artist_similarity.rs`](../backend-rs/crates/compute/src/ml/artist_similarity.rs) | [`ArtistSimilarityGraph.svelte`](../frontend-svelte/src/lib/components/ml/ArtistSimilarityGraph.svelte) | Session PPMI + Cosine Similarity + Weighted Label Propagation | No |
| 3 | **Taste Drift & Change-Point Detection** | `drift` (`taste-drift`) | [`taste_drift.rs`](../backend-rs/crates/compute/src/ml/taste_drift.rs) | [`TasteDriftTimeline.svelte`](../frontend-svelte/src/lib/components/ml/TasteDriftTimeline.svelte) | Quarterly Jensen-Shannon Divergence (JSD) + Z-score pivot detection | No |
| 4 | **Forgotten Gems (Anomaly Rediscovery)** | `anomaly` (`anomaly-rediscovery`) | [`anomaly_rediscovery.rs`](../backend-rs/crates/compute/src/ml/anomaly_rediscovery.rs) | [`AnomalyRediscovery.svelte`](../frontend-svelte/src/lib/components/ml/AnomalyRediscovery.svelte) | Historical vs. recent window drop-off + obsession-weighted impact ranking | No |
| 5 | **Obsession Half-Life & Burnout** | `obsession` (`obsession-lifecycle`) | [`obsession_lifecycle.rs`](../backend-rs/crates/compute/src/ml/obsession_lifecycle.rs) | [`ObsessionLifecycleRadar.svelte`](../frontend-svelte/src/lib/components/ml/ObsessionLifecycleRadar.svelte) | Post-peak zero-intercept OLS exponential decay half-life fit | No |
| 6 | **Next-Track Sequence Predictor** | `markov` (`next-track`) | [`markov.rs`](../backend-rs/crates/compute/src/ml/markov.rs) | [`NextTrackRecommender.svelte`](../frontend-svelte/src/lib/components/ml/NextTrackRecommender.svelte) | 1st-order Laplace-smoothed Markov Chain + session co-occurrence fallback | No |
| 7 | **Skip & Fatigue Insights** | `skip` (`skip-classifier`) | [`skip_classifier.rs`](../backend-rs/crates/compute/src/ml/skip_classifier.rs) | [`DeepSkipClassifier.svelte`](../frontend-svelte/src/lib/components/ml/DeepSkipClassifier.svelte) | Empirical Bayes Beta-Binomial shrinkage + local circadian skip risk | Yes |
| 8 | **Era Drift & Shannon Diversity** | `migration` (`genre-migration`) | [`genre_migration.rs`](../backend-rs/crates/compute/src/ml/genre_migration.rs) | [`GenreMigration.svelte`](../frontend-svelte/src/lib/components/ml/GenreMigration.svelte) | Yearly top-4 artist migration + Pielou normalized Shannon evenness | No |
| 9 | **Listening Contexts** | `kmeans` (`context-clusterer`) | [`kmeans.rs`](../backend-rs/crates/compute/src/ml/kmeans.rs) | [`ContextClusterer.svelte`](../frontend-svelte/src/lib/components/ml/ContextClusterer.svelte) | 7D circular-time K-Means++ + dynamic centroid semantic labeling | Yes |

> **Legacy Compatibility Aliases:** `capsule` (`sound_capsule.rs`) and `taste` (`taste_evolution.rs`) remain callable in `run_ml_model` for backward API compatibility, but are retired from the active UI in favor of Vault date filters, **Artist Similarity Graph**, and **Taste Drift & Pivots**.

---

## 3. Detailed Model Reference

### 3.1 Musical Personality & Archetype (`personality`)
- **Source:** [`backend-rs/crates/compute/src/ml/personality_profiler.rs`](../backend-rs/crates/compute/src/ml/personality_profiler.rs)
- **UI:** [`MusicalArchetypeProfiler.svelte`](../frontend-svelte/src/lib/components/ml/MusicalArchetypeProfiler.svelte)
- **Play Filter:** `ms_played >= 10,000` (10 seconds).
- **Methodology:**
  1. **Local Circadian Conversion:** Shifts every play timestamp by `-(tz_offset_minutes) * 60_000` ms. Plays with local hour `>= 21` or `<= 5` increment `nocturnal_plays`.
  2. **Four Core Behavioral Axes (0–100):**
     - **Loyalty Score:** `round(top_5_artist_plays / total_plays * 100)`.
     - **Nocturnal Score:** `round(nocturnal_plays / total_plays * 100)`.
     - **Patience (Completion) Score:** `round(completed / (completed + skipped) * 100)` where completed = `reason_end == "trackdone" || ms_played >= 30s` and skipped = `reason_end == "fwdbtn" || (ms_played < 30s && reason_end != "trackdone")`.
     - **Repeat Factor:** `round((1 - unique_tracks / total_plays) * 100)`.
  3. **Real Session Endurance:** Sorts valid plays chronologically and groups consecutive plays separated by `<= 30 min` (`SESSION_GAP_MS`) into listening sessions, returning average session duration in minutes.
  4. **Dominant Decade:** Tallies local calendar decades (`(year / 10) * 10`, e.g., `2010s`, `2020s`) and selects the peak decade.
  5. **Archetype Classification:** Maps the 4 dimensions into one of 6 profiles: *The Midnight Devotee*, *The Hyper-Genre Nomad*, *The Album Purist*, *The Daylight Connoisseur*, *The Monolithic Loyalist*, or *The Sonic Alchemist*.
- **Output (`PersonalityProfile`):**
  `{ archetypeTitle, archetypeBadge, tagline, summary, dominantTraits[], dimensions[{ name, leftLabel, rightLabel, score, description }], musicSignature: { topDecade, loyaltyRate, nocturnalRatio, skipTolerance, sessionEnduranceMins } }`

---

### 3.2 Artist Similarity Graph (`similarity`)
- **Source:** [`backend-rs/crates/compute/src/ml/artist_similarity.rs`](../backend-rs/crates/compute/src/ml/artist_similarity.rs)
- **UI:** [`ArtistSimilarityGraph.svelte`](../frontend-svelte/src/lib/components/ml/ArtistSimilarityGraph.svelte)
- **Algorithm Tag:** `SESSION_PPMI_COSINE_V1`
- **Play Filter:** `ms_played >= 20,000` and non-empty artist name.
- **Methodology:**
  1. **Vocabulary Selection:** Selects the top `120` artists by play count (`VOCAB_LIMIT = 120`) as the co-occurrence context space; top `24` artists (`GRAPH_NODE_LIMIT = 24`) form visible graph nodes.
  2. **Session Co-Occurrence Matrix:** Segments plays into `30-minute` listening sessions (`SESSION_GAP_MS`). Sessions with `> 35` unique artists (mega-shuffle bursts) are excluded to preserve signal quality. Counts per-artist session frequency `count(i)` and unordered pair frequency `count(i, j)`.
  3. **Positive Pointwise Mutual Information (PPMI):** For every pair with `count(i, j) >= 2`:
     $$\text{PPMI}(i, j) = \max\!\left(0,\; \ln\frac{P(i, j)}{P(i)\,P(j)}\right)$$
     where $P(i) = \text{count}(i)/S$ and $P(i, j) = \text{count}(i, j)/S$ over $S$ total sessions.
  4. **Cosine Similarity + Direct Affinity Blend:** Computes cosine similarity between each node pair's sparse PPMI row vectors over the 120-artist vocabulary:
     $$\text{score}(i, j) = 0.65 \cdot \frac{\mathbf{v}_i \cdot \mathbf{v}_j}{\|\mathbf{v}_i\|\,\|\mathbf{v}_j\|} + 0.35 \cdot \min\!\left(1,\; \frac{\text{PPMI}(i, j)}{3.0}\right)$$
     Keeps edges with `score >= 0.14` (and `co_occurrences >= 2` or `cosine >= 0.25`), retaining the top `3` strongest edges per node (deduplicated) for readability.
  5. **Weighted Label Propagation (Community Detection):** Runs up to `10` deterministic rounds where each node adopts the community label with highest summed edge weight among its neighbors. Groups with `>= 2` members become **Listening Orbits** labeled `<AnchorArtist> Orbit` with an internal `cohesionScore` (`0–100`).
- **Output (`ArtistSimilarityResult`):**
  `{ nodes[{ id, name, plays, hours, clusterId, degree, topNeighbor, topScore }], edges[{ source, target, similarity, coOccurrences, ppmi }], communities[{ id, label, anchorArtist, artists[], cohesionScore }], totalSessionsAnalyzed, totalArtistsEvaluated, algorithm }`

---

### 3.3 Taste Drift & Change-Point Detection (`drift`)
- **Source:** [`backend-rs/crates/compute/src/ml/taste_drift.rs`](../backend-rs/crates/compute/src/ml/taste_drift.rs)
- **UI:** [`TasteDriftTimeline.svelte`](../frontend-svelte/src/lib/components/ml/TasteDriftTimeline.svelte)
- **Algorithm Tag:** `JENSEN_SHANNON_DIVERGENCE_V1`
- **Play Filter:** `ms_played >= 20,000`, grouped into chronological quarters (`YYYY-Q1`..`YYYY-Q4`). Quarters with fewer than `25` plays (`4` on small datasets `< 1,000` plays) are excluded.
- **Methodology:**
  1. **Quarter-over-Quarter Jensen-Shannon Divergence (JSD):** For consecutive quarters with artist probability distributions $P$ and $Q$, let $M = \frac{1}{2}(P + Q)$:
     $$\text{JSD}_2(P \parallel Q) = \frac{1}{2}\sum_{a} P(a)\log_2\frac{P(a)}{M(a)} + \frac{1}{2}\sum_{a} Q(a)\log_2\frac{Q(a)}{M(a)} \in [0, 1]$$
     Scaled to `driftScore = round(JSD * 100)` (`0–100%`).
  2. **Pielou's Normalized Shannon Evenness:** For each quarter with $K$ unique artists:
     $$\text{entropyScore} = \text{round}\!\left(\frac{-\sum_a P(a)\ln P(a)}{\ln K} \times 100\right) \in [0, 100]$$
  3. **Z-Score Change-Point Detection:** Computes mean $\mu$ and standard deviation $\sigma$ of drift across all transition quarters. Quarters with $Z = (\text{drift} - \mu)/\sigma \ge 0.75$ (capped at top `5`, falling back to top `2` if `drift > 15%`) are flagged as **Taste Pivots**.
  4. **Artist Share Attribution:** For each pivot, computes share delta (`curr_share - prev_share`) across all artists in the consecutive quarters to surface the top 3 **Fading Rotation** (`delta < 0`) and top 3 **Rising Rotation** (`delta > 0`) artists.
- **Output (`TasteDriftResult`):**
  `{ periods[{ period, plays, driftScore, entropyScore, topArtist, isPivot }], pivots[{ period, previousPeriod, driftScore, zScore, exitingArtists[], risingArtists[], summary }], averageDrift, stabilityScore, mostVolatilePeriod, algorithm }`

---

### 3.4 Forgotten Gems / Anomaly Rediscovery (`anomaly`)
- **Source:** [`backend-rs/crates/compute/src/ml/anomaly_rediscovery.rs`](../backend-rs/crates/compute/src/ml/anomaly_rediscovery.rs)
- **UI:** [`AnomalyRediscovery.svelte`](../frontend-svelte/src/lib/components/ml/AnomalyRediscovery.svelte) *(includes 1-click Export to Spotify Playlist)*
- **Play Filter:** `ms_played >= 20,000`; minimum total plays `12` on large vaults (`>= 10,000` plays) or `6` on smaller vaults.
- **Methodology:**
  1. **Past vs. Recent Split:** Partitions active calendar months into a historical period (first 80%) and a recent window (last 20%, clamped to `1..=9` months).
  2. **Abandonment Criterion:** Retains tracks with `past_plays >= 5` and `recent_plays <= max(1, floor(past_plays * 0.12))`, computing `dropoffPct = clamp(round((past - recent)/past * 100), 50, 100)`.
  3. **Status Tiers:**
     - `COLD_TURKEY`: `dropoffPct >= 98 && past_plays >= 20`
     - `BURIED_TREASURE`: `dropoffPct >= 90`
     - `SUDDEN_DROP`: `recent_plays == 0`
     - `FADED_ANTHEM`: all other qualifying drop-offs
  4. **Impact-Weighted Ranking:** Sorts candidates by:
     $$\text{impact} = \frac{\text{dropoffPct}}{100} \cdot \text{past\_plays} \cdot \bigl(1 + 0.35 \ln(1 + \text{peak\_plays})\bigr)$$
     and returns the top `24` gems so major historical anthems outrank low-play outliers.
- **Output (`Artifact[]`):**
  `[{ trackName, artistName, albumName, albumImageUrl, peakPeriod, peakPlays, recentPlays, dropoffPct, totalPlays, totalHours, uri, status }]`

---

### 3.5 Obsession Half-Life & Burnout (`obsession`)
- **Source:** [`backend-rs/crates/compute/src/ml/obsession_lifecycle.rs`](../backend-rs/crates/compute/src/ml/obsession_lifecycle.rs)
- **UI:** [`ObsessionLifecycleRadar.svelte`](../frontend-svelte/src/lib/components/ml/ObsessionLifecycleRadar.svelte)
- **Play Filter:** `ms_played >= 25,000`; minimum `10` plays per track; top `25` tracks by total plays.
- **Methodology:**
  1. **True Post-Peak Exponential Decay Half-Life:** Identifies the track's `peak_month` ($N_{\text{peak}}$) and iterates across every calendar month $\Delta t \in [1, \min(36, \text{horizon})]$ after peak (including zero-play gap months). Fits a zero-intercept Ordinary Least Squares slope for $\ln((N_t + 0.25)/(N_{\text{peak}} + 0.25)) = -\lambda \Delta t$:
     $$\hat{\lambda} = \max\!\left(0.012,\; -\frac{\sum \Delta t \cdot y_t}{\sum \Delta t^2}\right), \qquad t_{1/2} = \text{clamp}\!\left(\text{round}\!\left(\frac{\ln 2}{\hat{\lambda}} \cdot 30.4375\right),\; 7,\; 1825\right)\text{ days}$$
  2. **Calendar Recency Decay Rate:** Sums plays in the last `3` calendar months relative to the dataset's latest timestamp (`recent_monthly_avg = recent_3m_plays / 3.0`) and computes `decayRate = clamp(round((peak - recent_monthly_avg) / peak * 100), 0, 100)`.
  3. **Lifecycle Phase Classification:**
     - `EVERGREEN`: `span_days > 300 && decayRate < 55 && days_since_last <= 120`
     - `DORMANT_LEGEND`: `days_since_last > 180 && total_plays >= 20`
     - `DECAYING`: `decayRate >= 70`
     - `SURGING`: `decayRate < 30 && recent_3m_plays >= 5`
     - `PEAK`: all other active tracks
- **Output (`TrackLifecycle[]`):**
  `[{ trackName, artistName, uri, totalPlays, totalHours, firstPlayed, lastPlayed, peakMonth, peakMonthPlays, halfLifeDays, decayRate, status, monthlyTimeline[{ month, plays }] }]`

---

### 3.6 Next-Track Sequence Predictor (`markov`)
- **Source:** [`backend-rs/crates/compute/src/ml/markov.rs`](../backend-rs/crates/compute/src/ml/markov.rs)
- **UI:** [`NextTrackRecommender.svelte`](../frontend-svelte/src/lib/components/ml/NextTrackRecommender.svelte)
- **Algorithm Tags:** `FIRST_ORDER_MARKOV_LAPLACE` | `SESSION_COOCCURRENCE_FALLBACK`
- **Play Filter:** Chronological consecutive pairs where both plays have `ms_played >= 20,000`, gap `<= 25 min` (`SESSION_GAP_MS`), and `from_key != to_key`.
- **Methodology:**
  1. **1st-Order Markov Transition Matrix:** Counts direct `track_i -> track_j` transitions within sessions. Computes matrix density `total_transitions / (V * (V - 1))` and top `10` recurring 2-track transitions (`count >= 2`).
  2. **Laplace-Smoothed Confidence:** For a selected seed track (defaults to most-transitioned track; seed selector capped to top `200` tracks to keep payloads lean at ~8–15 KB):
     $$P_{\text{raw}}(j \mid i) = \frac{c_{ij}}{\sum_k c_{ik}}, \qquad \text{fineTunedScore} = \text{round}\!\left(\frac{c_{ij} + 0.5}{\sum_k c_{ik} + 0.5 \cdot \max(2, d_i)} \times 100\right)$$
     where $d_i$ is the number of unique outgoing neighbors from track $i$. Confidence labels: `High` (`cnt >= 4`), `Medium` (`cnt >= 2`), `Emerging` (`cnt == 1`).
  3. **Data-Driven Session Co-Occurrence Fallback:** If a queried seed track has zero direct outgoing transitions, looks up artists most frequently co-played in the same `25-minute` sessions as the seed artist (zero hardcoded artist lists) and recommends their top tracks.
- **Output (`MarkovResult`):**
  `{ summary: { totalUniqueTracks, totalTransitions, matrixDensity, topSequences[], tuningStatus }, recommendation: { seedTrack, seedAlbumImageUrl, predictions[{ track, artist, probability, count, confidence, fineTunedScore, albumImageUrl, spotifyUri }], totalTransitionsFromSeed, tuningModel }, topTrackList[] }`

---

### 3.7 Skip & Fatigue Insights (`skip`)
- **Source:** [`backend-rs/crates/compute/src/ml/skip_classifier.rs`](../backend-rs/crates/compute/src/ml/skip_classifier.rs)
- **UI:** [`DeepSkipClassifier.svelte`](../frontend-svelte/src/lib/components/ml/DeepSkipClassifier.svelte)
- **Algorithm Tag:** `EMPIRICAL_BAYES_BETA_BINOMIAL`
- **Play Filter:** All plays within date range; minimum artist plays `12` (`4` when `total_plays < 500`).
- **Methodology:**
  1. **Skip / Completion Labeling:** `is_skip = (reason_end == "fwdbtn") || (ms_played < 30s && reason_end != "trackdone")`.
  2. **Empirical Bayes Beta-Binomial Shrinkage:** Pulls small-sample artist skip/completion rates toward the user's global baseline (`global_skip_p`, `global_comp_p`) using prior strength $m = 10$ virtual plays ($m = 3$ on small datasets):
     $$\hat{p}_{\text{skip}}(a) = \frac{\text{skips}_a + m \cdot p_{\text{global}}}{\text{plays}_a + m}$$
     Eliminates noisy 100% fatigue alerts on low-play artists and guarantees every score stays within `0..=100`.
  3. **Personalized Fatigue Threshold:** `clamp(round(overall_skip_rate * 1.35), 25, 80)`. Artists exceeding threshold are ranked into top `3` fatigue alerts (`HIGH`, `MODERATE`, `LOW`).
  4. **Local Time-of-Day Skip Risk:** Buckets local hours (`tzOffset`-adjusted) into Morning (`05–12`), Afternoon (`12–17`), Evening (`17–22`), and Late Night (`22–05`).
- **Output (`SkipInsights`):**
  `{ overallSkipRate, totalAnalyzed, personalizedThreshold, tuningModel, fatigueRecommendations[], topSkippedArtists[], topCompletedArtists[], timeOfDayRisk[] }`

---

### 3.8 Era Drift & Shannon Diversity (`migration`)
- **Source:** [`backend-rs/crates/compute/src/ml/genre_migration.rs`](../backend-rs/crates/compute/src/ml/genre_migration.rs)
- **UI:** [`GenreMigration.svelte`](../frontend-svelte/src/lib/components/ml/GenreMigration.svelte)
- **Play Filter:** `ms_played >= 20,000`, grouped by calendar year (`YYYY`); requires `>= 15` plays per year.
- **Methodology:**
  1. **Top-4 Artist Share per Year:** Computes exact percentage share `round(artist_plays / year_plays * 100)` and tags each era `<TopArtist>-dominant Era`.
  2. **Pielou Normalized Shannon Evenness (`diversityIndex`):**
     $$\text{diversityIndex} = \text{round}\!\left(\frac{-\sum_{a=1}^{K} p_a \ln p_a}{\ln K} \times 100\right) \in [0, 100]$$
     Measures how evenly listening was spread across all $K$ artists heard that year (`0` = single-artist monopoly, `100` = perfectly uniform exploration).
  3. **Cross-Era Continuity Ribbons (UI):** Connects artists who remain in the top 4 across consecutive years with cubic Bézier ribbons scaled by combined share.
- **Output (`EraMigrationNode[]`):**
  `[{ year, topArtists[{ name, share, plays }], soundDominance, diversityIndex }]`

---

### 3.9 Listening Contexts (`kmeans`)
- **Source:** [`backend-rs/crates/compute/src/ml/kmeans.rs`](../backend-rs/crates/compute/src/ml/kmeans.rs)
- **UI:** [`ContextClusterer.svelte`](../frontend-svelte/src/lib/components/ml/ContextClusterer.svelte)
- **Play Filter:** `ms_played >= 10,000`; uniform stride sampling up to `12,000` plays across the full history (`MAX_SAMPLED_VECTORS = 12_000`) while computing exact 24-hour and 7-day histograms across 100% of plays.
- **Methodology:**
  1. **7D Circular-Time Feature Vector (local `tzOffset`):**
     $$\mathbf{x} = \Bigl[\, 1.15\sin\!\left(\tfrac{2\pi h}{24}\right),\; 1.15\cos\!\left(\tfrac{2\pi h}{24}\right),\; 0.45\sin\!\left(\tfrac{2\pi d}{7}\right),\; 0.45\cos\!\left(\tfrac{2\pi d}{7}\right),\; 0.4\min\!\left(1, \tfrac{\text{sec}}{420}\right),\; 1.1\cdot\mathbb{I}_{\text{weekend}},\; \pm 1.2\cdot\text{platform} \,\Bigr]$$
     Circular `(sin, cos)` encoding preserves continuity across midnight (`23:00 ↔ 00:00`) and week boundaries (`Sat ↔ Sun`).
  2. **Deterministic K-Means++ Initialization:** Seeds centroid 1 at the point closest to the global mean, then iteratively chooses the point maximizing minimum squared Euclidean distance to existing centroids. Runs up to `24` Lloyd iterations until convergence.
  3. **Full-Catalog Share & Session Estimation:** Cluster `percentage` is computed over the sampled population (summing to `~100%`), `size` and artist counts are scaled back by `total_analyzed / sample_len`, and `avgSessionMinutes` scales the `30-min` inter-play gap proportionally to the sampling stride.
  4. **Dynamic Centroid-Driven Naming:** Scores each cluster against 6 behavioral archetypes (*Nocturnal Odyssey*, *Weekend Vitality*, *Deep Focus & Flow*, *Daily Commute & Transit*, *Morning Momentum*, *Evening Unwind*) using actual `nightOwlScore`, `weekendAffinity`, `desktopRatio`, `mobileRatio`, and `peakHour` — assigning unique semantic names without relying on cluster array indices.
- **Output (`ClusteringResult`):**
  `{ totalAnalyzed, clusters[{ id, name, description, icon, color, size, percentage, peakHour, topPlatform, topDay, sampleArtists[], avgSessionMinutes, avgDurationSec, characteristics: { nightOwlScore, weekendAffinity, desktopRatio, mobileRatio } }], hourlyDistribution[], dayDistribution[] }`

---

## 4. Verification & Testing

Run the pure-Rust compute and worker test suite (covers empty datasets, all 9 canonical models + legacy aliases, K-Means++ percentage sum, Empirical Bayes bounds, PPMI similarity, JSD drift, and timezone offsets):

```bash
# Windows (GNU toolchain)
cargo +stable-x86_64-pc-windows-gnu test --manifest-path backend-rs/Cargo.toml --workspace

# macOS / Linux
cd backend-rs && cargo test --workspace
```
