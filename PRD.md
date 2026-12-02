# Product Requirements Document (PRD): Spotify Dashboard & Lifetime Audio Vault OS

## 1. Executive Summary & Product Vision
- **Product Name:** Spotify Dashboard & Lifetime Audio Vault OS
- **Vision:** A high-performance, edge-native audio telemetry platform and lifetime streaming intelligence vault. It bridges real-time Spotify Web API playback telemetry with decade-spanning offline audio vault analytics extracted from Spotify Extended Streaming History archives, powered by a SvelteKit 2 / Svelte 5 frontend and a Rust Cloudflare Worker (`workers-rs`) compute backend.
- **Aesthetic & Identity:** **Gruvbox Flat Glass OS** — A precision pro-audio workstation blending frosted acrylic glassmorphism (`backdrop-blur-md`/`lg`), hairline specular borders, solid high-contrast pills, monospaced telemetry readouts, and zero emoticons with 100% clean `lucide-svelte` vector icons.

---

## 2. Target Personas & Core Use Cases

### 2.1 Target Personas
1. **Audiophile & Data Enthusiast (Alex):**
   - Wants deep acoustic telemetry (Danceability, Energy, Valence, Acousticness, Tempo/BPM) and granular multi-year listening trends without waiting for yearly Spotify Wrapped recaps.
2. **Lifetime Music Historian (Jordan):**
   - Possesses 10+ years of Spotify streaming archives (`my_spotify_data.zip` with 120k+ stream logs) and desires instant, offline-capable SQL queries, skip analysis, and habit shifts over time.
3. **Curator & Active Listener (Sam):**
   - Actively controls real-time Spotify playback, discovers niche sub-genres, and interacts with machine learning recommendation models (Markov chains, anomaly rediscovery, sound capsules).

---

## 3. Product Features & Functional Requirements

### 3.1 Live Spotify Telemetry Dashboard (`/`)
- **Live User Profile & Session Telemetry:** Real-time account status, follower counts, country, and subscription tier with seamless Spotify OAuth 2.0 and `sv_session` JWT session persistence.
- **Interactive Acoustic Radar & Popularity Matrix:** 6-axis SVG polygonal taste radar and mainstream-vs-underground popularity distribution curve.
- **Top Artists & Top Tracks Grid:** Dual-column lists with time-range tab filters (`4 Weeks`, `6 Months`, `All Time`), direct Spotify web links, and 30-second live audio previews.
- **Live Now Playing Deck:** Sticky bottom acrylic glass player with real-time progress interpolation and remote playback controls (Play, Pause, Next, Prev).
- **Sub-Genre Spectrum & Cloud:** Micro-genre frequency mapping weighted by artist affinity.
- **Catalog Discovery & Global Search:** Point lookups for artists, albums, and tracks with instant audio preview playback.

### 3.2 Lifetime Audio Vault OS (`/vault`)
- **Raw Extended History Ingestion:** Client-side ZIP unpacking (`jszip` + `vault-preprocess.ts`) and chunked backend ingestion (`POST /api/vault/batch-ingest`, `POST /api/vault/backup-zip`) handling 120,000+ playback events (`Streaming_History_Audio_*.json`, `endsong_*.json`).
- **Progressive Analytics Waterfall:**
  - *Hero Telemetry Band:* Total streams, total hours listened, date ranges, and completion rates.
  - *Top Artists & Tracks Catalog:* Ranked lifetime playback frequency and total listening duration.
  - *Vinyl Gallery (Top Albums):* High-resolution vinyl album covers with ranked tracklists.
  - *Monthly Velocity Barometer:* Historical listening volume bar charts by month and year.
  - *Calendar Streak Heatmap:* Day-by-day playback activity grid highlighting peak listening sessions.
  - *Circular Golden Hour Clock:* 24-hour radial clock visualizing circadian listening habits.
  - *Discovery vs Comfort Zone:* Ratio of new artist discoveries versus repeat comfort listening over time.
  - *Listening Session Analyzer:* Duration histograms and session depth breakdown.
  - *Behavioral Breakdown:* Skip rates, platform usage (iOS, Android, Desktop, Web Player), and track completion percentages.
- **Deep Dive Inspection Modules:**
  - *Artist Deep Dive:* Lifetime obsession curve, top 20 songs, catalog albums, and point lookups.
  - *Track Deep Dive:* First played, last played, skip count, completion rate, and month-by-month history.
  - *Album Deep Dive:* Full ranked tracklist breakdown and listening progression.

### 3.3 Pure-Rust Machine Learning Intelligence Suite (`spotify-vault-compute`)
All 9 statistical and machine learning models run in pure Rust inside `backend-rs/crates/compute/src/ml/` and are served on demand via `GET /api/vault/ml?model=...` with R2 read-through caching (`models/${userId}/${model}.json`):
1. **Musical Personality & MBTI Profiler (`personality` / `personality-profiler`):** Multi-dimensional psychological audio classifier decoding auditory archetypes.
2. **Time-Travel Sound Capsule Generator (`capsule` / `sound-capsule`):** Reconstructs 15-track acoustic atmosphere of selected historical years with vibe themes.
3. **Anomaly Rediscovery Engine (`anomaly` / `anomaly-rediscovery`):** Isolation outlier algorithm identifying once-obsessed songs that were abruptly abandoned (*Cold Turkey* vs *Buried Treasure*).
4. **Obsession Lifecycle & Burnout Predictor (`obsession` / `obsession-lifecycle`):** Half-life exponential decay model mapping track hyper-fixation curves versus listener fatigue.
5. **Markov Chain Next-Track Recommender (`markov` / `next-track`):** Transition probability matrix with Bayesian Dirichlet smoothing predicting sequence transitions between songs.
6. **Deep Skip & Fatigue Classifier (`skip` / `skip-classifier`):** Supervised multi-class skip classifier with adaptive Z-score thresholding detecting artist listening fatigue and time-of-day restlessness.
7. **Musical DNA & Genre Migration Flow (`migration` / `genre-migration`):** Multi-year tracking of dominant acoustic universe shifts and sonic diversity metrics.
8. **Context Lifestyle Clusterer (`kmeans` / `context-clusterer`):** Unsupervised K-Means clustering ($k=4$) categorizing streams into lifestyle patterns (*Deep Focus*, *Nocturnal Odyssey*, *Weekend Vitality*, *Daily Commute*).
9. **Taste Evolution Galaxy (`taste` / `taste-evolution`):** 2D dimensional taste reduction mapping multi-year sonic trajectory through acoustic space coordinates.

---

## 4. Technical Architecture & Non-Functional Requirements

### 4.1 Tech Stack & Platform
- **Frontend Framework:** SvelteKit 2 (`@sveltejs/kit`) & Svelte 5 (Runes) in `frontend-svelte/`
- **Frontend Edge Runtime:** Cloudflare Workers via `@sveltejs/adapter-cloudflare` with `BACKEND` Service Binding to `spotify-vault-worker`
- **Backend Edge Runtime:** Rust `workers-rs` 0.5 + `wasm-bindgen` (`wasm32-unknown-unknown`) in `backend-rs/`
- **Compute Crate:** `spotify-vault-compute` (`backend-rs/crates/compute/`) for pure-Rust analytics and ML
- **Relational Database:** Cloudflare D1 Serverless SQLite (`backend-rs/schema.sql`) with `PRAGMA foreign_keys = ON` and covering index (`idx_plays_user_timestamp_ms`)
- **Object Storage:** Cloudflare R2 (`spotify-vault-storage`, `BUCKET` binding) for raw ZIP archives and cached ML model outputs
- **Client Cache & Offline Fallback:** Browser `sessionStorage` (`sv_chart_v1_`), `localStorage`, and `IndexedDB` (`idb`)
- **Design & Styling:** Tailwind CSS v4 (`@tailwindcss/vite`), custom SVG visualizations, and `lucide-svelte`
- **Authentication:** Custom Rust HMAC-SHA256 (`HS256`) JWT in `sv_session` HTTP-only cookie with Spotify OAuth 2.0 and automatic token refresh
- **Testing:** `cargo test --workspace` (Rust compute & auth unit tests), `svelte-check`, and Playwright E2E test suite (`@playwright/test`)
- **Package Managers:** `pnpm` (`frontend-svelte/`) and `cargo` (`backend-rs/`)

### 4.2 Security, Session Lifecycle & Data Privacy
- **Strict 1-Day Session Expiry (`sv_session`):** Authentication tokens enforce a strict 24-hour lifetime (`Max-Age=86400`, verified against `created_at + 86_400_000`, `session_expires_at`, and `exp`). Past 24 hours, sessions expire automatically (`SessionExpiredError`), clear the `sv_session` cookie, and require user re-authentication.
- **Zero Token Leakage:** All Spotify `client_secret` and access/refresh tokens remain inside server-side `sv_session` HTTP-only cookies and Cloudflare Worker secrets (`backend-rs/.dev.vars` locally, `wrangler secret put` in production).
- **Authenticated D1 REST Gateway:** Direct SQL/CRUD access (`/query`, `/api/query`, `/api/d1/query`, `/rest/:table`) is protected by `X-Secret-Key`, `X-D1-Secret`, or `Authorization: Bearer` validated against `D1_REST_SECRET` / `AUTH_SECRET`.
- **Same-Origin Proxy Isolation:** `frontend-svelte/src/hooks.server.ts` proxies `/api/*` through Cloudflare's internal `BACKEND` Service Binding with `redirect: 'manual'`, eliminating cross-origin cookie friction.

### 4.3 Performance, Caching & Reliability SLA
- **4-Tier Cache-First Strategy:** Multi-layered cache (*L1 Isolate Memory `ISOLATE_PLAYS_CACHE`* -> *L2 Cloudflare Edge CDN `Cache::default()`* -> *L3 R2 Model Read-Through* -> *L4 D1 SQL Pushdown & 10k-row Batched Fallback*) delivers sub-millisecond to < 15ms edge responses.
- **Batched Edge Queries with Cooperative Yielding:** `load_plays_batched` chunks D1 extractions into 10,000-row pages (`D1_PLAY_CHUNK_SIZE = 10_000`) with explicit event-loop yields (`Delay::from(Duration::from_millis(0)).await`), staying safely within Cloudflare Worker CPU budgets.
- **1 Dedicated REST API per Visual Metric:** Each chart visualization and top dataset (`/api/vault/top-artists`, `/api/vault/top-tracks`, `/api/vault/analytics/:chart`) operates as an independent, cache-first REST API.
- **Sequential Waterfall & 3-Way Staggered Chart Waves:** `VaultDashboard.svelte` loads Summary KPI -> 40ms -> Top Artists & Top Tracks -> 40ms -> `ProgressiveVaultAnalytics.svelte`, which hydrates cached charts from `sessionStorage` and fetches remaining charts in **waves of 3 concurrent requests** (`WAVE_SIZE = 3`) with `untrack()` and `AbortController` cancellation.
- **Client-Side Direct Spotify Overlays:** Widgets such as `NowPlayingBar`, `TopTracks`, `TopArtists`, and `UserProfileCard` attempt direct `api.spotify.com` requests when an access token is available in `authStore`, falling back to `/api/spotify/*` via the Rust Worker proxy.

---

## 5. Implementation Milestones & Roadmap
- [x] **Milestone 1:** Spotify OAuth 2.0 authentication with Rust HMAC-SHA256 `sv_session` JWT cookies and automatic token rotation.
- [x] **Milestone 2:** Live Spotify telemetry dashboard (`/`) in Svelte 5 with SVG Taste Radar, Popularity Matrix, and `NowPlayingBar`.
- [x] **Milestone 3:** Cloudflare D1 relational schema (`backend-rs/schema.sql`) with covering index and R2 storage integration.
- [x] **Milestone 4:** Pure-Rust `spotify-vault-compute` crate implementing all 9 Machine Learning models and analytics pipelines.
- [x] **Milestone 5:** Gruvbox Flat Glass OS design system in Svelte 5 + Tailwind CSS v4 (frosted acrylics, solid pills, `lucide-svelte` iconography).
- [x] **Milestone 6:** Split edge architecture deploying `spotify-vault-worker` (`backend-rs/`) and `spotify-dashboard-svelte` (`frontend-svelte/`) connected via Cloudflare Service Binding (`BACKEND`).
- [x] **Milestone 7:** Rust unit test suite, `svelte-check`, Playwright E2E test suite, and repository documentation alignment.
