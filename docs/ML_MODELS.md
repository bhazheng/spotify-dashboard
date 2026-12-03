# Machine Learning Intelligence Suite (`spotify-vault-compute`)

> **Technical Architecture, Design Rationale ("The Why"), Evaluation Methodology, and Error Analysis for all 8 pure-Rust behavioral & statistical ML models running on Cloudflare Workers (WASM) over a user's full Lifetime Audio Vault.**

---

## 1. Architectural Rationale: Why These Models & Why Pure-Rust WASM?

Before documenting *what* each model computes, this section explains *why* the suite was designed around **interpretable statistical, probabilistic, and graph-based models in pure Rust (`wasm32-unknown-unknown`)** rather than deep neural networks or multi-user collaborative filtering.

### 1.1 Data Topology Constraints (Single-User Implicit Feedback)
A Lifetime Audio Vault contains **1 user's chronological implicit-feedback log** (typically $10^4$ to $2 \times 10^5$ streams spanning 3–12 years) with timestamps, `ms_played`, track/artist/album strings, platform, and `reason_start` / `reason_end`. There are **no explicit ratings**, **no audio-waveform DSP features** (Spotify deprecated public `/audio-features` endpoints), and **no cross-user interaction matrix** due to strict single-user privacy isolation (`user_id` partitioning in D1 and R2).

| Candidate Paradigm | Why Rejected for This System | Chosen Alternative |
| :--- | :--- | :--- |
| **Multi-User Collaborative Filtering (ALS / Matrix Factorization / Two-Tower)** | Impossible under single-user isolation; requires cross-user co-consumption matrices. | **Session-level PPMI + Cosine Similarity (`similarity`)** and **1st-order Markov + Session Co-Occurrence (`markov`)** derived purely from within-user temporal structure. |
| **Deep Sequence Models (GRU4Rec / SASRec / Transformers)** | High overfitting risk on sparse single-user vocabularies ($V \approx 5\text{k}\text{–}20\text{k}$ unique tracks), opaque predictions, and incompatible with Cloudflare Worker CPU/memory limits (128 MB RAM, millisecond edge budgets). | **Laplace-smoothed 1st-order Markov Chain (`markov`)** with deterministic $O(N)$ training, zero GPU dependency, and human-auditable transition counts. |
| **Supervised Deep Classifiers for Skip Prediction (XGBoost / MLP)** | Spotify Extended History lacks context features (volume, lock-screen state, queue source, audio tempo); complex tree/neural models overfit noise and memorize artist IDs without calibrated uncertainty. | **Empirical Bayes Beta-Binomial Shrinkage (`skip`)** which directly solves small-sample variance with closed-form posterior intervals and exact circadian risk attribution. |
| **Unsupervised K-Means Context Clustering (`kmeans` — Retired)** | Euclidean distance over mixed-scale circular features (hour-of-day, day-of-week, platform one-hot, duration) produced arbitrary cluster boundaries sensitive to feature scaling and forced synthetic lifestyle labels (*"Deep Focus"*, *"Commute"*) that conflated unrelated behaviors. | **Retired from the suite.** Circadian rhythm is measured transparently in Golden Hour analytics and `personality`/`skip` local-time buckets without arbitrary centroid labels. |

### 1.2 Edge Execution & Determinism Constraints
- **Zero-Cold-Start WASM Inference:** Compiling [`spotify-vault-compute`](../backend-rs/crates/compute/Cargo.toml) to `wasm32-unknown-unknown` eliminates external Python microservice latency, network serialization overhead, and GPU infrastructure cost. All 8 models execute in **O(N) to O(N log N)** time with deterministic outputs (stable tie-breaking by lexicographic key so R2 caches and unit tests are reproducible bit-for-bit).
- **Full-History Ingestion (Fixing Recency Truncation Bias):** Early iterations capped D1 play loading at `25,000` most recent rows (`LIMIT 25000`). Error analysis on a 123,622-play 10-year vault revealed that capping silently erased 80% of early listening history, distorting `anomaly` (no forgotten past), `drift` (missing early years), and `obsession` (truncated lifecycles). The pipeline now loads **all plays** in `10,000`-row chunks (`D1_PLAY_CHUNK_SIZE = 10_000`) with cooperative event-loop yielding and caches the decoded vector in L1 isolate memory (`ISOLATE_PLAYS_CACHE`).

### 1.3 Evidence-Driven Model Pruning (Why 3 Earlier Models Were Retired)
Error and redundancy audits reduced the suite from 11 candidate prototypes to **8 distinct, non-overlapping models**:
1. **Removed `kmeans` (Listening Contexts):** Arbitrary Euclidean scaling across circular time + categorical platform features produced unstable clusters whose prose labels overstated behavioral certainty.
2. **Retired `taste` (Taste Evolution Galaxy) from UI:** Its unnormalized co-occurrence graph was dominated by high-volume head artists (popularity bias) and lacked a quantitative change-point metric; replaced by **Artist Similarity Graph (`similarity`, PPMI + Cosine)** and **Taste Drift (`drift`, Quarterly JSD + Z-Score)**.
3. **Retired `capsule` (Sound Capsule) from UI:** Period summary statistics duplicated the main Vault date-range filter rather than providing distinct statistical modeling. *(Legacy API aliases `taste` and `capsule` remain callable for backward compatibility only.)*

---

## 2. Execution Pipeline & Shared Contracts

All ML models live in [`backend-rs/crates/compute/src/ml/`](../backend-rs/crates/compute/src/ml/mod.rs), are bridged into the Worker via [`backend-rs/src/compute_bridge.rs`](../backend-rs/src/compute_bridge.rs), and are served via:

```text
GET /api/vault/ml?model=<id>&userId=<uid>&start=<ms>&end=<ms>&tzOffset=<min>&params=<json>
```

### Query Parameters
| Parameter | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `model` | `string` | Yes | Canonical model ID or alias (see Section 3). |
| `userId` | `string` | No | Falls back to authenticated `sv_session` user ID. |
| `start`, `end` | `i64` (epoch ms) | No | Optional date-range filter (`0` or omitted = full all-time history). |
| `tzOffset` | `i32` (minutes) | No | JS `Date.getTimezoneOffset()` convention (`-420` = `UTC+7`). Applied to time-of-day models (`personality`, `skip`). |
| `seedTrack` | `string` | No | Seed track key (`TrackName:::ArtistName`) for `markov`. |
| `params` | JSON string | No | Optional JSON bag supporting `{ seedTrack, tzOffset, targetPeriod }`. |

### 4-Tier Caching & Timezone-Keyed Isolation
1. **L1 Hot Isolate Memory:** `load_plays_batched(&db, &user_id, None)` caches the full user play history in `ISOLATE_PLAYS_CACHE` (15-minute TTL).
2. **L2 Edge CDN Cache:** Canonical URL responses cached via `Cache::default()` (`max-age=86400`, `stale-while-revalidate=604800`).
3. **L3 Cloudflare R2 Read-Through:** All-time default outputs are persisted under `models-v2/${userId}/${model}.json` — or `models-v2/${userId}/${model}_tz${tzOffset}.json` for timezone-sensitive models (`personality`, `skip`) so users in different timezones never share UTC-skewed cached outputs (`X-Model-Cache: HIT-R2`).
4. **Client Memory Cache:** [`BehavioralAiHub.svelte`](../frontend-svelte/src/lib/components/ml/BehavioralAiHub.svelte) deduplicates in-flight requests per `(userId, model, dateRange, tzOffset, params)` and gates rendering behind `activeDataModel === selectedModel` to eliminate cross-model state race conditions.

---

## 3. Model Summary Matrix

| # | Model Name | Canonical ID | Algorithm / Method | Overfitting / Imbalance Guard | Primary Evaluation Metrics | TZ-Aware |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| 1 | **Musical Personality & Archetype** | `personality` | 4-axis behavioral profiler + 30-min session segmentation | 10s noise floor, bounded `[0, 100]` ratios, real session-gap check | Bootstrap stability ($\sigma_{\text{axis}}$), sensitivity to `tzOffset`, invariant bounds | Yes |
| 2 | **Artist Similarity Graph** | `similarity` | Session PPMI + Cosine Similarity + Weighted Label Propagation | PPMI head-bias correction, `>35`-artist mega-shuffle filter, `co_occ >= 2`, top-3 edge pruning | Newman Modularity $Q$, Intra-vs-Inter Community Lift, Edge Stability | No |
| 3 | **Taste Drift & Change-Point Detection** | `drift` | Quarterly Jensen-Shannon Divergence (JSD) + Z-score pivots | Min plays/quarter (`25` / `4`), symmetric bounded JSD, Pielou $H/\ln K$, $Z \ge 0.75$ cap | Pivot Precision / Recall / F1 vs. known catalog shifts, JSD variance | No |
| 4 | **Forgotten Gems (Anomaly Rediscovery)** | `anomaly` | Historical (80%) vs. recent (20%) drop-off + log-impact rank | Adaptive min-play support (`12` / `6`), `past >= 5`, $\ln(1 + \text{peak})$ dampening | Precision@K (user revival/export rate), False-Positive Drop-Off Rate | No |
| 5 | **Obsession Half-Life & Burnout** | `obsession` | Post-peak zero-intercept OLS exponential decay fit | Laplace-like $+0.25$ zero-month smoothing, $\lambda \ge 0.012$ floor, 36m horizon cap | Log-space RMSE & $R^2$ of decay fit, Phase Classification F1 | No |
| 6 | **Next-Track Sequence Predictor** | `markov` | 1st-order Laplace-smoothed Markov + session co-occurrence fallback | Additive $\alpha = 0.5$ smoothing, 25-min session gate, self-loop & mega-shuffle (`>25`) exclusion | Temporal-holdout Top-$K$ Hit Rate ($K=1,3,5$), MRR, Perplexity | No |
| 7 | **Skip & Fatigue Insights** | `skip` | Empirical Bayes Beta-Binomial shrinkage + local circadian risk | Prior strength $m = 10$ ($m = 3$ small), min plays (`12` / `4`), personalized threshold clamp `[25, 80]` | Brier Score, Expected Calibration Error (ECE), Fatigue Precision / Recall / F1 | Yes |
| 8 | **Era Drift & Shannon Diversity** | `migration` | Yearly top-4 artist migration + Pielou normalized evenness | `>= 15` plays/year gate, $\ln K$ normalization (prevents volume saturation) | Year-over-Year Rank Correlation ($\tau$), Evenness Coverage & Bounds | No |

---

## 4. Detailed Model Reference & Technical Rationale

---

### 4.1 Musical Personality & Archetype (`personality`)
- **Source:** [`personality_profiler.rs`](../backend-rs/crates/compute/src/ml/personality_profiler.rs) · **UI:** [`MusicalArchetypeProfiler.svelte`](../frontend-svelte/src/lib/components/ml/MusicalArchetypeProfiler.svelte)
- **Play Filter:** All plays within date range (includes instant skips `< 10s` for faithful patience/skip-tolerance analysis).

#### Methodology
1. **Local Circadian Conversion:** Shifts every play timestamp by `-(tz_offset_minutes) * 60_000` ms. Local hours `>= 21` or `<= 5` increment `nocturnal_plays`.
2. **Four Core Behavioral Axes (0–100):**
   - **Loyalty Score:** $\text{round}(\text{top\_5\_artist\_plays} / N \times 100)$
   - **Nocturnal Score:** $\text{round}(\text{nocturnal\_plays} / N \times 100)$
   - **Patience (Completion) Score:** $\text{round}(\text{completed} / (\text{completed} + \text{skipped}) \times 100)$ where `completed = (reason_end == "trackdone" || ms_played >= 30s)` and `skipped = (reason_end == "fwdbtn" || (ms_played < 30s && reason_end != "trackdone"))`.
   - **Repeat Factor:** $\text{round}((1 - V_{\text{tracks}} / N) \times 100)$.
3. **Real Session Endurance:** Sorts plays chronologically and merges consecutive plays separated by `<= 30 min` (`SESSION_GAP_MS`) to compute true mean session duration in minutes.
4. **Archetype Classification:** Rule-based decision tree mapping the 4 axes into 6 interpretable archetypes (*The Midnight Devotee*, *The Hyper-Genre Nomad*, *The Album Purist*, *The Daylight Connoisseur*, *The Monolithic Loyalist*, *The Sonic Alchemist*).

#### Rationale ("The Why")
- **Why a 4-Axis Transparent Profiler Instead of Unsupervised Archetype Clustering:**
  Unsupervised clustering (e.g., PCA + K-Means) across a single user's plays cannot cluster *the user* against a population without external multi-user training data. Explicit behavioral axes grounded in domain semantics (loyalty, circadian rhythm, completion patience, repetition) provide calibrated `0–100` coordinates that remain directly explainable and comparable across date ranges.
- **Why Real Session Segmentation Replaced Naive Ratios:**
  Estimating session endurance from `total_ms / active_days` overstates endurance when a user plays multiple short sessions per day. True `30-minute` inactivity gap segmentation matches standard web/streaming analytics conventions.
- **Handling Data Imbalance & Noise:**
  - Plays `< 10s` are excluded before axis scoring so accidental taps or rapid playlist scrubbing do not artificially depress `repeat_factor` or inflate `total_plays`.
  - Patience uses `completed / (completed + skipped)` rather than `completed / total_plays` so neutral endings (`logout`, `endplay`, `unexpected-exit`) do not bias the denominator.
  - All ratios clamp strictly to `[0, 100]` and guard against `N == 0` division-by-zero.
- **Evaluation Metrics & Validation:**
  - *Unit-Verified Invariants:* Empty dataset safety, all 4 axis bounds in `[0, 100]`, monotonic shift in `nocturnalRatio` when `tzOffset` changes by 12 hours (`compute_tests.rs`).
  - *Offline Stability Protocol:* Bootstrap resampling ($B = 200$ sessions) to measure axis standard error ($\sigma_{\text{axis}} < 2.0$ points on vaults with $N \ge 5{,}000$) and archetype assignment agreement rate (% of bootstrap resamples mapping to the same archetype).
- **Error Analysis & Known Failure Modes:**
  - *Timezone Travel / DST Shift:* A single static `tzOffset` (current browser offset) is applied historically. If a user lived abroad in an earlier year, historical nocturnal scores carry an offset error equal to the timezone delta. *Mitigation:* Cache keys include `_tz${offset}`, and users can isolate periods via date filters.
  - *Sample-Size Dependency of Repeat Factor:* Because unique track discovery follows Heaps' law ($V \propto N^\beta, \beta < 1$), longer listening histories naturally yield slightly higher `1 - V/N` than 30-day windows. *Mitigation:* Clearly scoped to active date filter and paired with `loyaltyRate`.
  - *Discrete Boundary Flicker:* Decision-tree thresholds (e.g., `nocturnal >= 40`) can flip archetypes if a user sits at 39 vs. 40. *Mitigation:* The UI always surfaces all 4 continuous axis bars alongside the discrete badge.

- **Output (`PersonalityProfile`):**
  `{ archetypeTitle, archetypeBadge, tagline, summary, dominantTraits[], dimensions[{ name, leftLabel, rightLabel, score, description }], musicSignature: { topDecade, loyaltyRate, nocturnalRatio, skipTolerance, sessionEnduranceMins } }`

---

### 4.2 Artist Similarity Graph (`similarity`)
- **Source:** [`artist_similarity.rs`](../backend-rs/crates/compute/src/ml/artist_similarity.rs) · **UI:** [`ArtistSimilarityGraph.svelte`](../frontend-svelte/src/lib/components/ml/ArtistSimilarityGraph.svelte)
- **Algorithm Tag:** `SESSION_PPMI_COSINE_V1` · **Play Filter:** `ms_played >= 20,000` and non-empty artist name.

#### Methodology
1. **Vocabulary & Node Selection:** Top `120` artists by play count (`VOCAB_LIMIT = 120`) define the distributional context space; top `24` artists (`GRAPH_NODE_LIMIT = 24`) form visible graph nodes.
2. **Session Co-Occurrence Matrix:** Segments plays into `30-minute` sessions (`SESSION_GAP_MS`). Sessions with `> 35` unique artists are excluded. Counts per-artist session frequency `count(i)` and unordered pair frequency `count(i, j)`.
3. **Positive Pointwise Mutual Information (PPMI):** For pairs with `count(i, j) >= 2`:
   $$\text{PPMI}(i, j) = \max\!\left(0,\; \ln\frac{P(i, j)}{P(i)\,P(j)}\right), \qquad P(i)=\frac{\text{count}(i)}{S},\; P(i,j)=\frac{\text{count}(i,j)}{S}$$
4. **Blended Cosine + Direct Affinity Score:**
   $$\text{score}(i, j) = 0.65 \cdot \frac{\mathbf{v}_i \cdot \mathbf{v}_j}{\|\mathbf{v}_i\|\,\|\mathbf{v}_j\|} + 0.35 \cdot \min\!\left(1,\; \frac{\text{PPMI}(i, j)}{3.0}\right)$$
   Retains edges with `score >= 0.14` and (`co_occurrences >= 2` or `cosine >= 0.25`), keeping the top `3` strongest edges per node (deduplicated).
5. **Weighted Label Propagation:** Up to `10` deterministic iterations assigning each node to the highest total incident edge weight community; groups with `>= 2` members become **Listening Orbits** with internal `cohesionScore` (`0–100`).

#### Rationale ("The Why")
- **Why PPMI + Cosine Over Raw Co-Occurrence or Word2Vec/SGNS:**
  - *Raw co-occurrence fails under power-law artist imbalance:* A user's #1 most-played artist appears in hundreds of sessions and therefore co-occurs with almost everyone by pure chance, collapsing the graph into a useless star topology. **PPMI** divides joint probability $P(i, j)$ by the independence baseline $P(i)P(j)$, mathematically cancelling popularity bias and isolating true *distributional affinity*.
  - *Why blend 65% Cosine (2nd-order) + 35% Direct PPMI (1st-order):* Two artists in the same genre/mood may rarely appear in the exact same 30-minute session (zero direct edge) yet share the exact same neighborhood of co-played artists (high Cosine similarity over the 120-artist PPMI context vectors). Conversely, a pure cosine score can miss tight duo pairings. The `0.65 / 0.35` blend captures both direct pairing and shared-context equivalence.
  - *Why deterministic PPMI + Label Propagation over SGNS/Node2Vec:* Levy & Goldberg (2014) proved that Skip-Gram with Negative Sampling implicitly factorizes a shifted PPMI matrix. Exact sparse PPMI over $120 \times 120$ achieves equivalent distributional semantics in `< 5 ms` with **zero stochastic seed drift** and zero hyperparameter instability.
- **Handling Data Imbalance, Sparsity & Overfitting:**
  - **Mega-Shuffle Exclusion (`sess.len() <= 35`):** Large shuffled playlists ("Liked Songs" marathon) generate $\binom{k}{2}$ false-positive edges between unrelated artists. Capping session cardinality at 35 unique artists removes quadratic noise inflation.
  - **Minimum Support (`count(i, j) >= 2`):** Prevents one-off accidental overlaps from producing huge spurious PMI spikes ($\ln(S / 1)$).
  - **Positive Clamp (`max(0, PMI)`):** Discards noisy negative PMI values, which are notoriously unreliable in sparse count matrices.
  - **Top-3 Per-Node Sparsification:** Prevents "hairball" over-connected graphs and keeps Label Propagation from collapsing all 24 nodes into a single giant community.
- **Evaluation Metrics & Validation:**
  - *Graph Quality Metrics:*
    - **Newman-Girvan Modularity $Q \in [-0.5, 1]$:** Measures edge density inside detected Listening Orbits relative to a degree-preserving random null model (target $Q > 0.25$ on multi-genre vaults).
    - **Intra-vs-Inter Community Lift:** Ratio of mean PPMI for within-orbit pairs vs. cross-orbit pairs (should satisfy $\text{Lift} > 2.0\times$).
    - **Holdout Session Link Prediction (AUC / Precision@3):** Train PPMI on first 80% of sessions; evaluate whether top-3 predicted neighbors appear together in the final 20% of sessions.
  - *Unit-Verified Invariants:* Verified deterministic community separation and `SESSION_PPMI_COSINE_V1` edge weights on synthetic multi-cluster listening fixtures (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Spotify Autoplay / Radio Bleed:* If the user regularly lets Spotify Autoplay continue after an album finishes, algorithmically inserted tracks co-occur in the same 30-minute window as the user's deliberate choices. *Mitigation:* `ms_played >= 20s` filters immediate skips of unwanted autoplay tracks; future improvement could down-weight `reason_start == "trackdone"` transitions from unfamiliar artists.
  - *Single-Artist Binge Sessions:* Artists listened to exclusively in solo-album marathons (`sess.len() == 1`) have zero co-occurrences and appear as isolated nodes (`degree == 0`). This is mathematically honest (no false edges fabricated) rather than an error, though it can look sparse for pure album-listeners.
  - *Featured Artist Credit Splitting:* Spotify Extended History stores only the primary artist string (`master_metadata_album_artist_name`), so collaborations credited to different lead artists are treated as separate nodes.

- **Output (`ArtistSimilarityResult`):**
  `{ nodes[{ id, name, plays, hours, clusterId, degree, topNeighbor, topScore }], edges[{ source, target, similarity, coOccurrences, ppmi }], communities[{ id, label, anchorArtist, artists[], cohesionScore }], totalSessionsAnalyzed, totalArtistsEvaluated, algorithm }`

---

### 4.3 Taste Drift & Change-Point Detection (`drift`)
- **Source:** [`taste_drift.rs`](../backend-rs/crates/compute/src/ml/taste_drift.rs) · **UI:** [`TasteDriftTimeline.svelte`](../frontend-svelte/src/lib/components/ml/TasteDriftTimeline.svelte)
- **Algorithm Tag:** `JENSEN_SHANNON_DIVERGENCE_V1` · **Play Filter:** `ms_played >= 20,000`, grouped by calendar quarter (`YYYY-Q1`..`YYYY-Q4`).

#### Methodology
1. **Quarter-over-Quarter Jensen-Shannon Divergence (JSD):** For consecutive quarters with empirical artist distributions $P$ and $Q$, let $M = \frac{1}{2}(P + Q)$:
   $$\text{JSD}_2(P \parallel Q) = \frac{1}{2}\sum_a P(a)\log_2\frac{P(a)}{M(a)} + \frac{1}{2}\sum_a Q(a)\log_2\frac{Q(a)}{M(a)} \in [0, 1]$$
   Scaled to `driftScore = round(JSD * 100)`.
2. **Pielou's Normalized Shannon Evenness:**
   $$\text{entropyScore} = \text{round}\!\left(\frac{-\sum_a P(a)\ln P(a)}{\ln K} \times 100\right) \in [0, 100]$$
3. **Z-Score Pivot Detection:** Flags quarters where $Z = (\text{drift} - \mu) / \sigma \ge 0.75$ (capped at top `5`, falling back to top `2` when `drift > 15%`), attributing the top 3 exiting (`delta < 0`) and rising (`delta > 0`) artists.

#### Rationale ("The Why")
- **Why Jensen-Shannon Divergence (JSD) Over KL Divergence, Cosine Distance, or L1/Total Variation:**
  - **Why not KL Divergence ($D_{\text{KL}}(P \parallel Q)$)?** KL divergence is asymmetric and explodes to $+\infty$ whenever a brand-new artist appears in quarter $Q$ that had $P(a) = 0$ in quarter $P$ — which happens in *every single quarter* of real music listening. Smoothing KL introduces arbitrary sensitivity to the smoothing constant $\epsilon$.
  - **Why JSD wins:** Because $M = \frac{1}{2}(P + Q)$ always has strictly positive support wherever either $P$ or $Q$ is positive, $\text{JSD}_2(P \parallel Q)$ is **always finite, symmetric, smooth, and naturally bounded in $[0, 1]$** (with $\sqrt{\text{JSD}}$ forming a true metric). `0%` means identical taste distribution; `100%` means completely disjoint artist sets.
  - **Why Quarterly Buckets Over Monthly or Yearly:** Yearly buckets blur rapid seasonal/life-event shifts (too coarse), while monthly buckets suffer from high finite-sample sampling variance whenever a user travels or listens lightly for 2–3 weeks (too noisy). Quarterly windows balance statistical power against temporal resolution.
- **Handling Data Imbalance, Sparsity & Overfitting:**
  - **Minimum Quarter Support (`min_bucket_plays = 25`, or `4` when `N < 1000`):** Small-sample distributions exhibit severe upward bias in JSD (Miller-Madow finite-sample effect: two small random draws from the *same* underlying distribution look disjoint). Dropping sparse quarters prevents false pivot spikes from vacation/offline gaps.
  - **Adaptive Z-Score Normalization ($Z \ge 0.75$):** Different users have vastly different baseline churn (an eclectic explorer averages `65%` drift every quarter; a loyalist averages `25%`). A fixed global threshold (e.g., `drift > 60%`) would either flag every quarter or none. Standardizing against the user's own $(\mu, \sigma)$ isolates *personally anomalous* taste pivots.
  - **Pielou's Evenness ($H / \ln K$):** Raw Shannon entropy $H$ grows mechanically with the number of unique artists $K$, causing high-volume quarters to saturate. Dividing by $\ln K$ decouples exploration breadth from listening volume.
- **Evaluation Metrics & Validation:**
  - *Change-Point Evaluation Protocol:* Evaluate detected pivots against annotated ground-truth taste shifts (e.g., major album release binges, playlist/life transitions, or synthetic regime-switch streams) using **Precision**, **Recall**, **F1-score** (with $\pm 1$ quarter tolerance window), and **Detection Delay**.
  - *Finite-Sample Bias Check:* Null-hypothesis permutation test (shuffling plays uniformly within two halves of a stationary quarter) to verify false-pivot rate stays `< 5%`.
  - *Unit-Verified Invariants:* Exact bounds `0 <= driftScore <= 100`, `0 <= entropyScore <= 100`, `stabilityScore = 100 - averageDrift`, and pivot attribution sign consistency (`exiting.delta < 0`, `rising.delta > 0`) (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Residual Finite-Sample JSD Bias on Unequal Quarter Volumes:* Comparing a 30-play quarter against a 3,000-play quarter still inflates JSD because the 30-play quarter can cover at most 30 artists. *Mitigation:* `min_bucket_plays = 25` filters the worst cases; the UI displays exact `plays` count per quarter tooltip for transparency.
  - *Calendar Boundary Artifacts:* A major discovery starting on March 25 splits across Q1 and Q2, diluting peak drift across two consecutive transitions. *Future Improvement:* Sliding overlapping 90-day windows with 30-day stride.
  - *Single-Album Release Spikes:* Obsessing over one newly released album for 3 weeks can trigger a Z-score pivot even if the rest of the catalog stayed stable — though `risingArtists` explicitly surfaces this so the user immediately sees whether a pivot was a 1-artist binge or a broad shift.

- **Output (`TasteDriftResult`):**
  `{ periods[{ period, plays, driftScore, entropyScore, topArtist, isPivot }], pivots[{ period, previousPeriod, driftScore, zScore, exitingArtists[], risingArtists[], summary }], averageDrift, stabilityScore, mostVolatilePeriod, algorithm }`

---

### 4.4 Forgotten Gems / Anomaly Rediscovery (`anomaly`)
- **Source:** [`anomaly_rediscovery.rs`](../backend-rs/crates/compute/src/ml/anomaly_rediscovery.rs) · **UI:** [`AnomalyRediscovery.svelte`](../frontend-svelte/src/lib/components/ml/AnomalyRediscovery.svelte)
- **Play Filter:** `ms_played >= 20,000`; minimum track total plays `12` (`>= 10,000`-play vaults) or `6` (smaller vaults).

#### Methodology
1. **Past vs. Recent Split:** Partitions active calendar months into historical (first 80%) and recent (last 20%, clamped to `1..=9` months).
2. **Abandonment Criterion:** Retains tracks with `past_plays >= 5` and `recent_plays <= max(1, floor(past_plays * 0.12))`, computing `dropoffPct = clamp(round((past - recent)/past * 100), 50, 100)`.
3. **Status Classification:** `COLD_TURKEY` (`>= 98% && past >= 20`), `BURIED_TREASURE` (`>= 90%`), `SUDDEN_DROP` (`recent == 0`), `FADED_ANTHEM` (remaining qualifiers).
4. **Impact-Weighted Ranking:**
   $$\text{impact} = \frac{\text{dropoffPct}}{100} \cdot \text{past\_plays} \cdot \bigl(1 + 0.35\ln(1 + \text{peak\_plays})\bigr)$$
   Returns top `24` rediscovery candidates.

#### Rationale ("The Why")
- **Why Historical-vs-Recent Drop-Off + Log-Impact Ranking Instead of Pure Percentage Drop-Off or Isolation Forest:**
  - *Why pure percentage drop-off fails:* A track played 5 times in 2019 and 0 times recently has a `100%` drop-off — equal to an anthem played 240 times in 2019 and 0 times recently. Ranking by raw `dropoffPct` floods the UI with forgettable low-play tracks.
  - *Why log-dampened peak multiplier (`1 + 0.35 ln(1 + peak_plays)`):* Multiplying by `past_plays` prioritizes genuinely loved songs, while the logarithmic peak factor rewards intense past obsessions without letting a single runaway 500-play-in-one-month outlier drown out sustained favorites.
  - *Why adaptive window clamping (`1..=9` months):* On a 10-year vault, an unclamped 20% window would be 24 months (too wide — tracks abandoned 18 months ago wouldn't be detected). Clamping the recent window to at most 9 months ensures "forgotten" reflects true recent absence.
- **Handling Data Imbalance & Noise:**
  - Adaptive minimum support (`12` vs `6` plays) scales automatically with vault size so new users still get meaningful results while power users avoid long-tail clutter.
  - Tracks with `ms_played < 20s` are excluded so skipped previews never count as past love or accidental recent plays.
- **Evaluation Metrics & Validation:**
  - *Offline & Online Product Metrics:*
    - **Rediscovery Precision@K (Proxy: Playlist Export / Replay Conversion Rate):** Fraction of top-24 surfaced tracks the user exports to Spotify or replays within 30 days.
    - **Temporal Backtest Revival Recall:** Split history at $T - 12\text{ months}$, run `anomaly` at $T - 12\text{m}$, and measure what fraction of tracks the user *organically rediscovered* in $[T-12\text{m}, T]$ appeared in the top-24 recommendations (Recall@24, NDCG@24).
  - *Unit-Verified Invariants:* Verified that high-past / zero-recent tracks qualify with `dropoffPct == 100` while actively played tracks are excluded (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Remaster / Single-vs-Album Duplicate URI Splitting:* If a user listened to `"Track X (Single)"` in 2019 and switched to `"Track X (2022 Remaster)"` recently, string-keyed matching (`track:::artist`) flags the original version as `COLD_TURKEY` even though the user still plays the song! *Future Mitigation:* Fuzzy title normalization stripping `(Remastered ...)`, `(Deluxe)`, and ` - Single` suffixes.
  - *Intentional Permanent Retirement vs. Forgotten Gem:* The log cannot distinguish a song the user *forgot* from a song they actively *grew sick of* (or associate with a bad memory). *Mitigation:* Pairing with `skip` insights surfaces whether recent encounters ended in `fwdbtn` skips; future versions can penalize candidates with high recent skip rates.
  - *Seasonal Music False Positives:* Holiday/seasonal tracks played heavily every December look `COLD_TURKEY` when queried in October. *Mitigation:* Clearly displays `peakPeriod` (e.g., `2021-12`) so the user spots seasonal patterns immediately.

- **Output (`Artifact[]`):**
  `[{ trackName, artistName, albumName, albumImageUrl, peakPeriod, peakPlays, recentPlays, dropoffPct, totalPlays, totalHours, uri, status }]`

---

### 4.5 Obsession Half-Life & Burnout (`obsession`)
- **Source:** [`obsession_lifecycle.rs`](../backend-rs/crates/compute/src/ml/obsession_lifecycle.rs) · **UI:** [`ObsessionLifecycleRadar.svelte`](../frontend-svelte/src/lib/components/ml/ObsessionLifecycleRadar.svelte)
- **Play Filter:** `ms_played >= 25,000`; minimum `10` plays per track; top `25` tracks by total plays.

#### Methodology
1. **Post-Peak Zero-Intercept OLS Exponential Decay Fit:** From `peak_month` ($N_{\text{peak}}$) across every subsequent calendar month $\Delta t \in [1, \min(36, \text{horizon})]$ (including zero-play gap months), transforms $y_t = \ln\!\bigl((N_t + 0.25)/(N_{\text{peak}} + 0.25)\bigr)$ and solves the closed-form zero-intercept regression $y_t = -\lambda \Delta t$:
   $$\hat{\lambda} = \max\!\left(0.012,\; -\frac{\sum \Delta t \cdot y_t}{\sum \Delta t^2}\right), \qquad t_{1/2} = \text{clamp}\!\left(\text{round}\!\left(\frac{\ln 2}{\hat{\lambda}} \cdot 30.4375\right),\; 7,\; 1825\right)\text{ days}$$
2. **Calendar Recency Decay Rate:** Compares the last 3 calendar months' average (`recent_3m_plays / 3.0`) against `peak_month_plays`: `decayRate = clamp(round((peak - recent_monthly_avg) / peak * 100), 0, 100)`.
3. **Lifecycle Phase Classification:** `EVERGREEN`, `DORMANT_LEGEND`, `DECAYING`, `SURGING`, or `PEAK`.

#### Rationale ("The Why")
- **Why Zero-Intercept OLS Exponential Decay Replaced Heuristic Span Ratios:**
  - Early naive heuristics estimated half-life from `(last_played - first_played) / 2` or only iterated over *active* non-zero months. Ignoring zero-play gap months caused a track played 50 times in Jan 2020 and 1 time in Jan 2024 to look like a 4-year slow decay instead of a 25-day burnout!
  - Modeling post-peak listening as exponential decay $N(t) = N_{\text{peak}} e^{-\lambda \Delta t}$ anchored at $N(0) = N_{\text{peak}}$ (hence zero intercept in log-space) over **every calendar month including zeros** produces a physically meaningful half-life in days ($t_{1/2} = \frac{\ln 2}{\lambda} \cdot 30.4375$).
- **Handling Data Imbalance, Sparsity & Overfitting:**
  - **Zero-Month Regularization (`+0.25` pseudo-count):** Since $\ln(0)$ is undefined, adding `0.25` smoothly handles zero-play months without aggressively flattening the decay curve (unlike `+1.0`, which distorts tracks with `peak_plays ≈ 10`).
  - **36-Month Post-Peak Horizon Cap:** Caps $\Delta t \le 36$ so an ancient track from 2016 doesn't have 80 trailing zero months dominating $\sum \Delta t^2$ and skewing $\hat{\lambda}$ artificially downward.
  - **Floor & Clamp ($\hat{\lambda} \ge 0.012$, $t_{1/2} \in [7, 1825]$ days):** Prevents negative or near-zero slopes (on rising/flat evergreen tracks) from producing infinite or negative half-lives.
  - **25-Second Filter:** Slightly stricter than `20s` to ensure obsession counts represent genuine plays, not repeated song-intro sampling.
- **Evaluation Metrics & Validation:**
  - *Regression Goodness-of-Fit Protocol:*
    - **Log-Space RMSE:** $\sqrt{\frac{1}{T}\sum_{t=1}^{T}(y_t + \hat{\lambda}\Delta t)^2}$ and **Coefficient of Determination ($R^2$)** across each track's post-peak trajectory to identify tracks that follow smooth exponential burnout vs. bimodal resurgence.
    - **Phase Label Predictive Accuracy / F1:** Predict next-quarter play volume (`active` vs. `dormant`) from current lifecycle status (`EVERGREEN`/`SURGING` vs. `DECAYING`/`DORMANT_LEGEND`) on a temporal split.
  - *Unit-Verified Invariants:* Verified `halfLifeDays` stays bounded in `[7, 1825]`, `decayRate` in `[0, 100]`, and `monthlyTimeline` chronological ordering (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Bimodal / Resurgent Tracks (Model Misspecification):* If a track peaks in 2019, dies for 2 years, and gets rediscovered in 2022, a single-exponential decay curve fits poorly (high RMSE) and reports an averaged intermediate half-life. *Mitigation:* The UI renders the full `monthlyTimeline` sparkline so bimodal resurgence is immediately visible alongside `halfLifeDays`.
  - *Right-Censoring of New Releases:* A track that peaked in the *current* month has `horizon == 0` post-peak months, so decay cannot yet be observed; it receives the fallback `SURGING`/`PEAK` classification until post-peak months accumulate.
  - *Single-Month Peak Noise:* A track played 10 times spread over 10 months (`peak == 1` or `2`) has a flat curve; the `min_plays >= 10` and `top 25` filters ensure only genuine high-play obsessions are modeled.

- **Output (`TrackLifecycle[]`):**
  `[{ trackName, artistName, uri, totalPlays, totalHours, firstPlayed, lastPlayed, peakMonth, peakMonthPlays, halfLifeDays, decayRate, status, monthlyTimeline[{ month, plays }] }]`

---

### 4.6 Next-Track Sequence Predictor (`markov`)
- **Source:** [`markov.rs`](../backend-rs/crates/compute/src/ml/markov.rs) · **UI:** [`NextTrackRecommender.svelte`](../frontend-svelte/src/lib/components/ml/NextTrackRecommender.svelte)
- **Algorithm Tags:** `FIRST_ORDER_MARKOV_LAPLACE` | `SESSION_COOCCURRENCE_FALLBACK`
- **Play Filter:** Chronological consecutive pairs with both `ms_played >= 20,000`, gap `<= 25 min` (`SESSION_GAP_MS`), and `from_key != to_key`.

#### Methodology
1. **1st-Order Markov Transition Matrix:** Counts direct within-session transitions $c_{ij} = \text{count}(i \to j)$. Computes matrix density $E / (V(V-1))$ and top `10` recurring 2-track transitions (`count >= 2`).
2. **Laplace-Smoothed Confidence:**
   $$P_{\text{raw}}(j \mid i) = \frac{c_{ij}}{\sum_k c_{ik}}, \qquad \text{fineTunedScore} = \text{round}\!\left(\frac{c_{ij} + 0.5}{\sum_k c_{ik} + 0.5 \cdot \max(2, d_i)} \times 100\right)$$
   where $d_i$ is the out-degree (unique outgoing neighbors) of track $i$. Confidence labels: `High` (`cnt >= 4`), `Medium` (`cnt >= 2`), `Emerging` (`cnt == 1`).
3. **Data-Driven Session Co-Occurrence Fallback:** When a queried seed track has zero direct outgoing transitions, looks up artists most frequently co-played in the same `25-minute` sessions (`2 <= session_artists <= 25`) and recommends their top tracks — zero hardcoded artist lists.

#### Rationale ("The Why")
- **Why 1st-Order Laplace-Smoothed Markov Chain Instead of Higher-Order ($n \ge 2$) Markov or RNN/Transformer:**
  - *Curse of Dimensionality in Higher-Order Chains:* With $V \approx 10{,}000$ unique tracks, a 2nd-order chain has $V^2 = 10^8$ possible bigram states; over 99% of bigrams occur once, causing extreme sparsity and zero generalization.
  - *Why Additive Laplace Smoothing ($\alpha = 0.5$, Jeffreys Prior):* Under raw MLE ($P_{\text{raw}} = c_{ij} / \sum_k c_{ik}$), a track played only once (`c = 1, total = 1`) reports a misleading `100%` confidence, outranking a rock-solid transition observed 18 out of 20 times (`90%`). Applying $\alpha = 0.5$ shrinks the 1-for-1 transition to $(1 + 0.5)/(1 + 1.0) = 75\%$ while keeping 18-of-20 near $88\%$, directly controlling small-sample overfitting.
  - *Why Top-200 Seed Catalog Cap (`TOP_SEED_LIMIT = 200`):* Returning every unique track key in JSON bloated payloads to `> 2 MB` on large vaults; capping the selector to the top 200 transitioned tracks keeps payloads at `~8–15 KB` while preserving custom arbitrary `seedTrack` queries.
- **Handling Data Imbalance, Sparsity & Overfitting:**
  - **Self-Loop Exclusion (`from_key != to_key`):** Single-track "Repeat One" binges would otherwise make every song predict itself with `90%+` probability.
  - **25-Minute Session Boundary Gate:** Prevents false transitions between the last song played at midnight and the first song played at 8:00 AM the next morning.
  - **Co-Occurrence Fallback Mega-Shuffle Cap (`session_artists <= 25`):** Prevents long radio/shuffle dumps from polluting fallback artist associations.
- **Evaluation Metrics & Validation:**
  - *Temporal Train/Test Split Protocol (Chronological 80% Train / 20% Holdout):*
    - **Hit Rate@K ($K \in \{1, 3, 5\}$):** Fraction of holdout within-session transitions $(i \to j_{\text{true}})$ where $j_{\text{true}}$ appears in the top-$K$ predictions from seed $i$.
    - **Mean Reciprocal Rank (MRR):** $\frac{1}{|T_{\text{test}}|} \sum \frac{1}{\text{rank}(j_{\text{true}})}$, rewarding correct top-1 ordering over top-5.
    - **Perplexity:** $\exp\!\bigl(-\frac{1}{|T_{\text{test}}|} \sum \ln \hat{P}_{\text{smooth}}(j_{\text{true}} \mid i)\bigr)$ to tune smoothing $\alpha \in \{0.1, 0.5, 1.0\}$.
    - **Fallback Coverage Rate:** Percentage of cold-start seed queries gracefully resolved by `SESSION_COOCCURRENCE_FALLBACK` vs. empty output.
  - *Unit-Verified Invariants:* Verified deterministic top-1 prediction on synthetic sequential sessions (`Paranoid Android -> Karma Police`), session-gap separation, and fallback behavior (`compute_tests.rs`, `compute_bridge.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Fixed Album Tracklist Dominance:* Listeners who play full albums in order produce very high transition counts (`Track 1 -> Track 2`), which are genuinely predictive of their listening habits but reflect album track ordering rather than cross-artist curation. *Mitigation:* Displays both artist and album art so users immediately distinguish same-album sequences from cross-artist transitions.
  - *Shuffle / Autoplay Noise:* Shuffle sessions inject uniform low-count transitions (`cnt == 1`), increasing out-degree $d_i$ and slightly lowering smoothed scores for genuine sequences. *Mitigation:* `fineTunedScore` + explicit `High` / `Medium` / `Emerging` confidence badges isolate recurring sequences from single shuffle coincidences.
  - *Deleted / Renamed Track Strings:* If the user queries a remastered track title that has no direct transitions, the model falls back to artist-level session co-occurrence rather than failing.

- **Output (`MarkovResult`):**
  `{ summary: { totalUniqueTracks, totalTransitions, matrixDensity, topSequences[], tuningStatus }, recommendation: { seedTrack, seedAlbumImageUrl, predictions[{ track, artist, probability, count, confidence, fineTunedScore, albumImageUrl, spotifyUri }], totalTransitionsFromSeed, tuningModel }, topTrackList[] }`

---

### 4.7 Skip & Fatigue Insights (`skip`)
- **Source:** [`skip_classifier.rs`](../backend-rs/crates/compute/src/ml/skip_classifier.rs) · **UI:** [`DeepSkipClassifier.svelte`](../frontend-svelte/src/lib/components/ml/DeepSkipClassifier.svelte)
- **Algorithm Tag:** `EMPIRICAL_BAYES_BETA_BINOMIAL` · **Play Filter:** All plays in date range; minimum artist plays `12` (`4` when `total_plays < 500`).

#### Methodology
1. **Binary Event Labeling:** `is_skip = (reason_end == "fwdbtn") || (ms_played < 30s && reason_end != "trackdone")`; `is_complete = !is_skip && (reason_end == "trackdone" || ms_played >= 30s)`.
2. **Empirical Bayes Beta-Binomial Shrinkage:** Shrinks every artist's empirical skip and completion rate toward the user's global baseline (`global_skip_p`, `global_comp_p`) using prior pseudo-count $m = 10$ ($m = 3$ on small datasets `< 500` plays):
   $$\hat{p}_{\text{skip}}(a) = \frac{\text{skips}_a + m \cdot p_{\text{global}}}{\text{plays}_a + m}, \qquad \hat{p}_{\text{comp}}(a) = \frac{\text{completions}_a + m \cdot p_{\text{comp,global}}}{\text{plays}_a + m}$$
3. **Personalized Fatigue Threshold:** `threshold = clamp(round(overall_skip_rate * 1.35), 25, 80)`. Artists exceeding threshold are ranked into top `3` fatigue alerts (`HIGH`, `MODERATE`, `LOW`).
4. **Local Time-of-Day Skip Risk:** Buckets `tzOffset`-adjusted local hours into Morning (`05–12`), Afternoon (`12–17`), Evening (`17–22`), and Late Night (`22–05`).

#### Rationale ("The Why")
- **Why Empirical Bayes Beta-Binomial Shrinkage Instead of Raw Skip Rate (MLE) or Logistic Regression:**
  - *Raw MLE fails catastrophically on imbalanced artist counts:* An artist with 4 plays and 4 skips has a raw skip rate of `100%`, whereas a heavily rotated artist with 500 plays and 350 skips has `70%`. Under raw MLE, noisy low-count artists hijack the entire Top Skipped / Fatigue leaderboard (classic Stein/James-Stein paradox & small-sample variance).
  - *Why Beta-Binomial Conjugate Posterior:* Modeling $\theta_a \sim \text{Beta}(\alpha_0, \beta_0)$ with empirical prior mean $p_{\text{global}}$ and concentration $m = \alpha_0 + \beta_0 = 10$ produces the exact closed-form posterior mean $\hat{p}_{\text{skip}}(a) = \frac{s_a + m p_{\text{global}}}{n_a + m}$. Small-sample artists shrink safely toward the user's baseline; high-volume artists ($n_a \gg 10$) converge asymptotically to their true empirical rate.
  - *Why Personalized Threshold (`1.35×` global skip rate, clamped `[25, 80]`):* A patient listener with an `8%` global skip rate experiences genuine fatigue when an artist hits `25%`, whereas an impatient playlist-skimmer with a `55%` global skip rate isn't fatigued until `74%`. Scaling relative to baseline eliminates false alerts across heterogeneous listener personas.
- **Handling Data Imbalance, Sparsity & Overfitting:**
  - **Adaptive Support Gate (`min_plays = 12`, or `4` when `N < 500`):** Guarantees sufficient evidence before flagging an artist as fatigued or most-completed.
  - **Guaranteed Calibration Bounds:** Because $p_{\text{global}} \in [0, 1]$ and $s_a \le n_a$, posterior probabilities are strictly bounded in $[0, 1]$ (`0..=100%`) without ad-hoc clipping.
  - **Local Timezone Isolation:** Applying `offset_datetime(p.ts, -(tz_offset) * 60_000)` prevents UTC-midnight wraparound from mislabeling local daytime skips as "Late Night Risk".
- **Evaluation Metrics & Validation:**
  - *Probabilistic & Classification Evaluation Protocol (80/20 Temporal Split):*
    - **Brier Score:** $\frac{1}{N_{\text{test}}} \sum (y_i - \hat{p}_{\text{skip}}(a_i))^2$ and **Log-Loss (Binary Cross-Entropy)** comparing Empirical Bayes shrinkage ($m = 10$) against unsmoothed MLE ($m = 0$) to quantify variance reduction on low-play artists.
    - **Expected Calibration Error (ECE):** Measures alignment between predicted skip probability deciles and actual holdout skip frequency.
    - **Fatigue Alert Precision / Recall / F1:** Evaluate whether artists flagged as `HIGH`/`MODERATE` fatigue exhibit a measurable drop in listening share (`> 30%` decline) in the subsequent quarter.
  - *Unit-Verified Invariants:* Verified `EMPIRICAL_BAYES_BETA_BINOMIAL` bounds, shrinkage monotonicity (low-sample 100%-raw artist pulled below 100%), and `tzOffset` circadian bucket shifting (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Short Tracks, Interludes & Skits (`< 30s` False-Skip Trap):* A 22-second album interlude played to completion has `reason_end == "trackdone"`. Our rule explicitly checks `reason != "trackdone"` before treating `ms_played < 30_000` as a skip — preventing false skips on valid short interludes! However, if older Spotify export records omit `reason_end` (`None`), short tracks `< 30s` can still be misclassified as skips.
  - *Queue Scrubbing & "Hunting for a Song":* Rapidly tapping next (`fwdbtn`) 10 times across a playlist attributes skips to intermediate artists the user wasn't actually fatigued by. *Mitigation:* Empirical Bayes shrinkage (`m = 10`) plus `min_plays >= 12` prevents isolated scrubbing bursts from triggering fatigue alerts.
  - *Non-Stationary Fatigue (Historical vs. Current):* Over an all-time 10-year window, an artist the user used to complete 95% of the time in 2018–2023 but started skipping 80% of the time in 2025 has a diluted all-time skip rate. *Mitigation:* Users can switch the Vault date filter to `Last 6M` / `Last 1Y` to isolate acute recent burnout; future enhancement could apply exponential recency weighting to skips.

- **Output (`SkipInsights`):**
  `{ overallSkipRate, totalAnalyzed, personalizedThreshold, tuningModel, fatigueRecommendations[], topSkippedArtists[], topCompletedArtists[], timeOfDayRisk[] }`

---

### 4.8 Era Drift & Shannon Diversity (`migration`)
- **Source:** [`genre_migration.rs`](../backend-rs/crates/compute/src/ml/genre_migration.rs) · **UI:** [`GenreMigration.svelte`](../frontend-svelte/src/lib/components/ml/GenreMigration.svelte)
- **Play Filter:** `ms_played >= 20,000`, grouped by calendar year (`YYYY`); requires `>= 15` plays per year.

#### Methodology
1. **Top-4 Artist Share per Year:** Computes exact percentage share `round(artist_plays / year_plays * 100)` and tags each year `<TopArtist>-dominant Era`.
2. **Pielou Normalized Shannon Evenness (`diversityIndex`):**
   $$\text{diversityIndex} = \text{round}\!\left(\frac{-\sum_{a=1}^{K} p_a \ln p_a}{\ln K} \times 100\right) \in [0, 100]$$
3. **Cross-Era Continuity Ribbons (UI):** Connects artists persisting in the top 4 across consecutive years with cubic Bézier ribbons scaled by combined share.

#### Rationale ("The Why")
- **Why Pielou's Normalized Shannon Evenness ($H / \ln K$) Over Raw Shannon Entropy ($H$) or Unique Artist Count ($K$):**
  - *Unique artist count $K$ is confounded by volume:* A year with 15,000 plays naturally touches more unique artists than a partial year with 2,000 plays, even if the user spent 60% of the big year obsessing over one artist.
  - *Raw Shannon entropy $H = -\sum p_a \ln p_a$ has an unbounded upper limit ($\ln K$):* Comparing raw $H$ across years with different $K$ cannot cleanly map to a `0–100%` scale without saturating at 100% on large catalogs.
  - *Why Pielou's Evenness wins:* Dividing $H$ by $\ln K$ yields a scale-free `[0, 1]` index measuring true *distributional evenness* (`0` = single-artist monopoly, `100` = perfectly uniform rotation across every artist heard that year).
- **Why Artist-Level Era Migration Instead of Spotify Genre Tags:**
  Spotify Extended Streaming History JSON exports **do not contain genre strings**, and Spotify's Web API artist-genre metadata is notoriously sparse/inconsistent (many indie and non-Western artists have `genres: []`). Modeling era dominance directly on artist shares ensures **100% coverage with zero API enrichment dependency**.
- **Handling Data Imbalance & Noise:**
  - **Minimum Yearly Support (`>= 15` plays):** Drops partial setup/export boundary years (e.g., 3 streams recorded on Dec 31 of an account creation year) that would otherwise distort the timeline with 100% single-artist monopolies.
  - **Guard against $K \le 1$:** Explicitly returns `diversityIndex = 0` when $K \le 1$ to prevent `0 / ln(1) = 0/0 = NaN`.
- **Evaluation Metrics & Validation:**
  - *Descriptive & Stability Metrics:*
    - **Bootstrap Confidence Interval on `diversityIndex`:** Resampling plays within each year verifies estimation stability ($\pm < 1.5$ index points for years with $\ge 500$ plays).
    - **Consistency with Quarterly JSD (`drift`):** Cross-check that years showing major top-4 turnover (broken Bézier continuity ribbons) correlate positively (Spearman $\rho > 0.5$) with higher mean quarterly JSD in `drift`.
  - *Unit-Verified Invariants:* Exact year ordering, `diversityIndex` in `[0, 100]`, top-4 descending share ordering, and empty/low-play year filtering (`compute_tests.rs`).
- **Error Analysis & Known Failure Modes:**
  - *Partial Current Year Bias:* In January or February of the current year, `YYYY` may barely clear 15 plays, causing an unrepresentative top-4 era snapshot until more months accumulate. *Mitigation:* Visualizes exact play counts per artist alongside share percentages.
  - *Top-4 Truncation Blindspot:* If a user's #5 artist jumps from 4% to 6% while #1–#4 stay fixed, the ribbon view won't display #5. *Mitigation:* `diversityIndex` is computed over **all $K$ artists** (not just top 4), so broad catalog expansion is still captured numerically.
  - *Long-Tail Sensitivity of $\ln K$:* Adding 500 single-play shuffle artists increases $\ln K$ slightly faster than $H$, which can modestly pull `diversityIndex` down during heavy radio/discovery years — an inherent mathematical property of Pielou's evenness (interpretable as *"having 500 one-off artists while concentrating plays on a core 10 is genuinely uneven"*).

- **Output (`EraMigrationNode[]`):**
  `[{ year, topArtists[{ name, share, plays }], soundDominance, diversityIndex }]`

---

## 5. Cross-Cutting Error Analysis & Mitigation Matrix

Across all 8 models, real-world errors originate primarily from **Spotify Extended Streaming History data artifacts** rather than numerical bugs. The table below documents each root cause, affected models, implemented mitigations, and future hardening paths:

| Error / Noise Source | Affected Models | Root Cause in Streaming Logs | Implemented Mitigation | Future Hardening Path |
| :--- | :--- | :--- | :--- | :--- |
| **Recency Truncation Bias** | `anomaly`, `drift`, `obsession`, `migration` | Early `LIMIT 25000` D1 query silently dropped early years on large vaults. | **Fixed:** `load_plays_batched` loads 100% of plays in 10k-row yielded chunks + L1 isolate cache. | Incremental watermark compaction for vaults $> 500\text{k}$ plays. |
| **Small-Sample Variance (Popularity / Sparse Tail)** | `skip`, `markov`, `similarity`, `drift`, `anomaly` | Low-play artists/tracks hit extreme `0%` or `100%` MLE rates or spurious PMI spikes. | Empirical Bayes Beta-Binomial ($m=10$), Laplace smoothing ($\alpha=0.5$), PPMI + `co_occ >= 2`, adaptive min-support gates (`12`/`25`/`15`). | Expose 95% Bayesian credible intervals in tooltips for low-support items. |
| **Mega-Shuffle / Radio Contamination** | `similarity`, `markov` | Long shuffled queues create $\binom{k}{2}$ false co-occurrences between unrelated artists. | Cardinality caps (`<= 35` artists in `similarity`, `<= 25` in `markov` fallback) + `>= 20s` play filter. | Down-weight sessions with high `shuffle == true` ratio or `reason_start == "trackdone"` autoplay chains. |
| **UTC vs. Local Timezone Skew** | `personality`, `skip` | Raw Spotify timestamps are UTC; evaluating local circadian hours in UTC shifts night/day by up to 12 hours. | **Fixed:** Client `tzOffset` threaded to Rust + R2 cache isolated under `_tz${offset}`. | Store per-play historical timezone if IP/country metadata is imported. |
| **Metadata & Remaster String Fragmentation** | `anomaly`, `obsession`, `markov`, `similarity` | `"Song (2021 Remaster)"` vs. `"Song"` or featured-artist changes split play counts across distinct keys. | Normalized whitespace trimming; artist-level fallback in `markov`. | Canonical track-title normalizer stripping `(Remaster)`, `(Deluxe)`, and `feat.` suffixes or joining on ISRC. |
| **Short-Track / Interlude Misclassification** | `skip`, `personality` | Tracks shorter than 30s played fully would trigger `ms_played < 30s` skip heuristics. | Explicit `reason_end != "trackdone"` guard before flagging `< 30s` as a skip. | Cross-reference Spotify track `duration_ms` from catalog enrichment (`ms_played / duration_ms < 0.35`). |
| **Stale Cross-Model UI State Race** | All 8 UI views | Rapidly tapping between object-backed and array-backed models rendered the new component for 1 tick with the previous model's payload. | **Fixed:** `activeDataModel === selectedModel` render gating + synchronous state reset + `Array.isArray` guards. | — |

---

## 6. Verification & Automated Testing

Every model's mathematical invariants, boundary conditions, and empty-dataset resilience are continuously verified in the pure-Rust workspace test suite ([`compute_tests.rs`](../backend-rs/crates/compute/tests/compute_tests.rs), [`compute_bridge.rs`](../backend-rs/src/compute_bridge.rs)) and Playwright API integration suite ([`rust-api.spec.ts`](../e2e/rust-api.spec.ts)):

```bash
# Run pure-Rust compute + worker unit tests (Windows GNU toolchain)
cargo +stable-x86_64-pc-windows-gnu test --manifest-path backend-rs/Cargo.toml --workspace

# macOS / Linux
cd backend-rs && cargo test --workspace

# Rebuild Cloudflare Worker WASM bundle
cd backend-rs && node build-worker.mjs

# Run Playwright E2E verification
npx playwright test
```
