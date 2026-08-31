# Product Requirements Document (PRD): Spotify Dashboard & Lifetime Audio Vault OS

## 1. Executive Summary & Product Vision
- **Product Name:** Spotify Dashboard & Lifetime Audio Vault OS
- **Vision:** A high-performance, serverless monolith audio telemetry platform and lifetime streaming intelligence vault. It bridges real-time Spotify Web API playback telemetry with decade-spanning offline audio vault analytics extracted from Spotify Extended Streaming History archives.
- **Aesthetic & Identity:** **Gruvbox Flat Glass OS** — A precision pro-audio workstation blending frosted acrylic glassmorphism (`backdrop-blur-md`/`lg`), hairline specular borders, solid high-contrast pills, monospaced telemetry readouts, and zero emoticons with 100% clean Lucide vector icons.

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
- **Live User Profile & Session Telemetry:** Real-time account status, follower counts, country, and subscription tier with seamless PKCE OAuth 2.0 and instant Demo Mode preview toggle.
- **Interactive Acoustic Radar & Popularity Matrix:** 6-axis SVG polygonal taste radar and mainstream-vs-underground popularity distribution curve.
- **Top Artists & Top Tracks Grid:** Dual-column virtualized lists with time-range tab filters (`4 Weeks`, `6 Months`, `All Time`), direct Spotify web links, and 30-second live audio previews.
- **Live Now Playing Deck:** Sticky bottom acrylic glass player with real-time second-by-second progress interpolation and remote playback controls (Play, Pause, Next, Prev).
- **Sub-Genre Spectrum & Cloud:** Micro-genre frequency mapping weighted by artist affinity.
- **Catalog Discovery & Global Search:** Point lookups for artists, albums, and tracks with instant audio preview playback.

### 3.2 Lifetime Audio Vault OS (`/vault`)
- **Raw Extended History Ingestion:** Client and server-side streaming ZIP ingestion pipeline handling 120,000+ playback events (`Streaming_History_Audio_*.json`, `endsong_*.json`).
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

### 3.3 Server-Side Machine Learning Intelligence Suite
1. **Musical Personality & MBTI Profiler (`PersonalityProfilerService`):** Multi-dimensional psychological audio classifier decoding auditory archetypes.
2. **Time-Travel Sound Capsule Generator (`SoundCapsuleService`):** Reconstructs 15-track acoustic atmosphere of selected historical years with vibe themes.
3. **Anomaly Rediscovery Engine (`AnomalyRediscoveryService`):** Isolation outlier algorithm identifying once-obsessed songs that were abruptly abandoned (*Cold Turkey* vs *Buried Treasure*).
4. **Obsession Lifecycle & Burnout Predictor (`ObsessionLifecycleService`):** Half-life exponential decay model mapping track hyper-fixation curves versus listener fatigue.
5. **Markov Chain Next-Track Recommender (`MarkovService`):** Transition probability matrix with Bayesian Dirichlet smoothing predicting sequence transitions between songs.
6. **Deep Skip & Fatigue Classifier (`SkipClassifierService`):** Supervised multi-class skip classifier with adaptive Z-score thresholding detecting artist listening fatigue and time-of-day restlessness.
7. **Musical DNA & Genre Migration Flow (`GenreMigrationService`):** Multi-year tracking of dominant acoustic universe shifts and sonic diversity metrics.
8. **Context Lifestyle Clusterer (`KMeansService`):** Unsupervised K-Means clustering ($k=4$) categorizing streams into lifestyle patterns (*Deep Focus*, *Nocturnal Odyssey*, *Weekend Vitality*, *Daily Commute*).
9. **Taste Evolution Galaxy (`TasteEvolutionService`):** 2D dimensional taste reduction mapping multi-year sonic trajectory through acoustic space coordinates.

---

## 4. Technical Architecture & Non-Functional Requirements

### 4.1 Tech Stack & Platform
- **Framework:** Next.js 16.3.1 (App Router, Turbopack) & React 19.2.8
- **Edge Deployment:** Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`)
- **Relational Database:** Cloudflare D1 Serverless SQLite with `PRAGMA foreign_keys = ON` and composite covering indexes
- **Object Storage:** Cloudflare R2 (`spotify-vault-storage`) for raw ZIP archives, JSON datasets, and ML model weights
- **Client Cache & Offline Fallback:** Browser `IndexedDB` (`idb`) + `localStorage` for instant 0ms offline capability
- **Design & Styling:** Tailwind CSS v4, `tw-animate-css`, `motion/react`, `@base-ui/react`, Lucide React
- **Authentication:** Auth.js v5 (NextAuth v5 beta) with Spotify OAuth 2.0 PKCE and server-side token rotation
- **Testing:** Playwright E2E test suite (`@playwright/test`)
- **Package Manager:** `pnpm` v11

### 4.2 Security, Session Lifecycle & Data Privacy
- **Strict 1-Day Session Expiry:** Authentication tokens enforce a strict 24-hour lifetime (`maxAge: 86400`). Past 24 hours, sessions expire automatically and require user re-authentication.
- **Zero Token Leakage:** All Spotify `client_secret` and access/refresh tokens remain encrypted inside server-side HTTP-only cookies and Cloudflare environment secrets.
- **Authenticated D1 REST Gateway:** Direct database access protected by `X-Secret-Key` / `X-D1-Secret` authentication headers.
- **Safe Example Templates:** Clear separation of secret credentials with public [`.env.example`](file:///.env.example) and strict `.gitignore` rules preventing accidental credential exposure.

### 4.3 Performance, Caching & Reliability SLA
- **4-Tier Cache-First Strategy:** Multi-layered cache (*L1 Isolate Memory* -> *L2 Cloudflare Edge CDN* -> *L3 In-Memory Plays* -> *L4 Batched D1 Fallback*) delivers < 2ms edge responses.
- **Unbounded Batched Edge Queries:** The platform prevents Cloudflare Worker CPU timeouts by chunking D1 extractions into batches of 10,000 items with explicit microtask queue yielding (`yieldToQueue`), keeping per-loop blocking under 5ms.
- **Sequential API Loading & Splitting:** To avoid API cache stampedes and NextAuth JWT decryption overhead, UI components cascade in a delayed stagger (Summary -> 100ms -> Top Artists -> 120ms -> Top Tracks). Each chart maintains exactly 1 dedicated REST API. Client-side fetching attempts direct Spotify Web API requests first to bypass worker execution entirely.
- **1 Dedicated REST API per Visual Metric:** Each chart visualization and top dataset (`/api/vault/top-artists`, `/api/vault/top-tracks`, `/api/vault/analytics/[chart]`) operates as an independent, cache-first REST API.
- **Sequential Staggered Queue Execution:** Data fetching is orchestrated in a staged, non-blocking queue (*Summary KPI* -> *Top Artists* -> *Top Tracks* -> *Progressive Level 1-6 Charts*) to eliminate V8 CPU time limit exhaustion on Cloudflare Workers.
- **Uncapped 10k Batching with Microtask Yielding:** Lifetime dataset ingestion processes 10,000-row chunks using cooperative event loop yields (`yieldToQueue()`) and zero-allocation numeric timestamps, staying strictly below the 50ms CPU limit.
- **Zero Layout Shift & Virtualization:** High-density bento grids maintain smooth 60 FPS rendering across entire historical datasets.
- **Fault-Tolerant Fallbacks:** Automatic graceful degradation if Spotify API encounters rate limits (HTTP 429) or offline conditions.

---

## 5. Implementation Milestones & Roadmap
- [x] **Milestone 1:** Spotify OAuth 2.0 PKCE authentication with NextAuth v5 and token rotation.
- [x] **Milestone 2:** Live Spotify telemetry dashboard with Recharts, Taste Radar, and NowPlaying bar.
- [x] **Milestone 3:** Cloudflare D1 schema design, composite covering indexes, and R2 storage integration.
- [x] **Milestone 4:** Full 9-model Machine Learning Intelligence suite implementation.
- [x] **Milestone 5:** Gruvbox Flat Glass OS design system overhaul (frosted acrylics, solid pills, no emoticons).
- [x] **Milestone 6:** OpenNext serverless monolith integration, Cloudflare Workers deployment, and automated GitHub Actions CI/CD.
- [x] **Milestone 7:** Playwright E2E test suite integration and repository documentation alignment.
