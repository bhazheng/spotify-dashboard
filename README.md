# Spotify Dashboard & Lifetime Audio Vault OS

> **An edge-native audio telemetry platform and lifetime streaming intelligence vault, built with SvelteKit 2, Svelte 5, Tailwind CSS v4, Rust `workers-rs` 0.5, pure-Rust ML (`spotify-vault-compute`), and Cloudflare Edge (D1 SQLite, R2 Storage, Edge Cache, and Service Bindings).**

---

## Screenshots & UI Showcase

Built with **Material Design 3 Expressive** (dark tonal surfaces, organic pill & bento geometry, and spring-physics motion), shown below running on 10+ years of real Extended Streaming History (`128,466` streams / `5,933 hrs`).

### Lifetime Audio Vault Overview (`/vault`)
![Lifetime Audio Vault Overview](./docs/screenshots/vault-overview.png)
*KPI Bento (`128,466` Total Streams, `5,933 hrs`, `Mar 30, 2016 → Dec 3, 2026`), timeframe filters, Top Artists & Top Tracks with play/time toggles.*

### Core Views & Pure-Rust Behavioral Intelligence

| Live Studio (`/`) | Deep Vault Analytics (`/vault`) |
| :---: | :---: |
| ![Live Studio](./docs/screenshots/live-studio.png) | ![Deep Vault Analytics](./docs/screenshots/vault-analytics.png) |
| *Real-time Spotify telemetry hero, M3 Expressive Navigation Rail, and quick Vault launchpad.* | *Top Genres Spectrum and multi-year Listening Velocity & Peak Barometer (`2016–2026`).* |

| Behavioral Intelligence (8-Model Suite) | Artist Similarity Graph (`PPMI + Cosine`) |
| :---: | :---: |
| ![Behavioral Intelligence — Personality & Archetype](./docs/screenshots/ml-personality.png) | ![Artist Similarity Graph](./docs/screenshots/ml-similarity-graph.png) |
| *`2×4` ML model selector grid and 4-axis Musical Personality Profiler (**The Daylight Connoisseur**).* | *Circular chord network of session co-occurrences, `5` Label Propagation listening orbits, and strongest pairings.* |

### Taste Drift & Change-Point Detection (`Jensen-Shannon Divergence`)
![Taste Drift & Change-Point Detection](./docs/screenshots/ml-taste-drift.png)
*Quarterly Jensen-Shannon Divergence timeline across 42 quarters with Z-score pivot detection and top artist shift attribution.*

### Mobile Responsive Experience (`390×844`)
<p align="center">
  <img src="./docs/screenshots/vault-mobile.png" alt="Mobile Responsive Lifetime Vault" width="320" />
</p>
<p align="center"><em>Adaptive mobile layout with compact theme palette switcher and M3 Expressive Bottom Navigation Bar.</em></p>

---

## 1. System Architecture Topology

![System Architecture](./docs/architecture.svg)

The application runs as a split edge architecture across two Cloudflare Workers connected over a **Cloudflare Service Binding (`BACKEND`)**:

```text
┌───────────────────────────────────────────────────────────────────────────┐
│              FRONTEND WORKER (`frontend-svelte/` -> `spotify-dashboard-svelte`)
│  • SvelteKit 2 + Svelte 5 (Runes) + Tailwind CSS v4 + lucide-svelte       │
│  • Material Design 3 Expressive UI (`/` Live Telemetry, `/vault` Vault)    │
│  • Client Cache: sessionStorage (`sv_chart_v1_`), localStorage, IndexedDB │
│  • Server Hook Proxy (`src/hooks.server.ts`): `/api/*` -> `env.BACKEND`   │
└─────────────────────┬─────────────────────────────────▲───────────────────┘
                      │ Cloudflare Service Binding      │ JSON / 302 + Cookies
                      │ (`BACKEND` -> `spotify-vault-worker`)
                      ▼                                 │
┌─────────────────────┴─────────────────────────────────┴───────────────────┐
│               BACKEND WORKER (`backend-rs/` -> `spotify-vault-worker`)    │
│  • Rust `workers-rs` 0.5 + `wasm-bindgen` (`wasm32-unknown-unknown`)      │
│  • Auth: `sv_session` HMAC-SHA256 JWT (strict 24h / 86400s expiry)        │
│  • Compute Engine: `spotify-vault-compute` (`crates/compute/` — 8 ML)     │
│  • D1 SQL Pushdown + 10k-row Batched Loader + Authenticated D1 Gateway    │
└─────────────────────┬─────────────────────────────────▲───────────────────┘
                      │                                 │
           ┌──────────┴──────────┐           ┌──────────┴──────────┐
           ▼                     ▼           ▼                     ▼
┌──────────────────────┐ ┌──────────────────────────────────────────────────┐
│    Cloudflare R2     │ │                 Cloudflare D1                    │
│  (`BUCKET` binding)  │ │                 (`DB` binding)                   │
├──────────────────────┤ ├──────────────────────────────────────────────────┤
│ • backups/${userId}/ │ │ • artists, albums, tracks (shared catalog)       │
│ • models/${userId}/  │ │ • plays (user_id + covering index)               │
└──────────────────────┘ └──────────────────────────────────────────────────┘
```

* **Frontend Presentation & Proxy (`frontend-svelte/`):** SvelteKit 2 + Svelte 5 compiled with `@sveltejs/adapter-cloudflare`. `src/hooks.server.ts` proxies `/api/*` through `event.platform?.env?.BACKEND` in production (or `http://127.0.0.1:8787` locally) with `redirect: 'manual'`, preserving `302` OAuth redirects and `Set-Cookie` headers.
* **Rust Edge Backend (`backend-rs/`):** `spotify-vault-worker` built via `node build-worker.mjs` (`cargo build --target wasm32-unknown-unknown` + `wasm-bindgen` + `WorkerEntrypoint` ES module `build/worker/shim.mjs`).
* **Pure-Rust Compute Crate (`backend-rs/crates/compute/`):** `spotify-vault-compute` implements all Vault analytics aggregators and all 8 statistical/machine learning models in target-independent Rust.
* **Database & Storage (Cloudflare D1 + R2):** Relational SQLite (`backend-rs/schema.sql`) with `PRAGMA foreign_keys = ON` and composite covering index (`idx_plays_user_timestamp_ms`), paired with Cloudflare R2 (`spotify-vault-storage`) for ZIP archives and serialized ML model caches.

---

## 2. Tech Stack

| Layer | Technology | Location |
| :--- | :--- | :--- |
| **Frontend UI** | Svelte 5 (Runes), SvelteKit 2, TypeScript 5 | [`frontend-svelte/`](file:///frontend-svelte) |
| **Styling & Icons** | Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-svelte` | [`frontend-svelte/src/app.css`](file:///frontend-svelte/src/app.css) |
| **Frontend Runtime** | `@sveltejs/adapter-cloudflare` (`BACKEND` Service Binding) | [`frontend-svelte/wrangler.toml`](file:///frontend-svelte/wrangler.toml) |
| **Backend Worker** | Rust `workers-rs` 0.5 (`worker` crate), `wasm-bindgen` 0.2 | [`backend-rs/Cargo.toml`](file:///backend-rs/Cargo.toml) |
| **Analytics & ML** | Pure-Rust `spotify-vault-compute` crate (8 ML models) | [`backend-rs/crates/compute/`](file:///backend-rs/crates/compute) |
| **Database** | Cloudflare D1 Serverless SQLite | [`backend-rs/schema.sql`](file:///backend-rs/schema.sql) |
| **Object Storage** | Cloudflare R2 (`spotify-vault-storage`) | [`backend-rs/wrangler.toml`](file:///backend-rs/wrangler.toml) |
| **Testing** | `cargo test --workspace`, `svelte-check`, Playwright E2E | [`e2e/`](file:///e2e) |

---

## 3. Relational Database Schema (`backend-rs/schema.sql`)

The Cloudflare D1 SQL database enforces strict relational integrity with `PRAGMA foreign_keys = ON`, cascade rules, and a lean covering index:

```text
+------------------------------------+
|              ARTISTS               |  (Parent Entity)
+------------------------------------+
| name TEXT PRIMARY KEY (NOCASE)     |
| id TEXT (22-char Spotify ID)       |
| total_ms_played INTEGER            |
| total_plays INTEGER                |
| genres TEXT                        |
| image_url TEXT                     |
| spotify_uri TEXT                   |
| followers INTEGER                  |
| popularity INTEGER                 |
| needs_enrichment INTEGER           |
+-----------------+------------------+
                  | 1:N
                  +----------------------------------+
                  |                                  |
                  v                                  v
+------------------------------------+    +------------------------------------+
|               ALBUMS               |    |               TRACKS               |
+------------------------------------+    +------------------------------------+
| id TEXT PRIMARY KEY                |    | id TEXT PRIMARY KEY (22-char/local)|
| spotify_id TEXT                    |    | spotify_id TEXT                    |
| spotify_uri TEXT                   |    | spotify_uri TEXT                   |
| name TEXT (NOCASE)                 |    | name TEXT (NOCASE)                 |
| artist TEXT (FK -> artists.name)   |    | artist TEXT (FK -> artists.name)   |
| total_ms_played INTEGER            |    | album_id TEXT (FK -> albums.id)    |
| total_plays INTEGER                |    | album_name TEXT (NOCASE)           |
| image_url TEXT                     |    | album_image_url TEXT               |
| release_date TEXT                  |    | audio_preview_url TEXT             |
+-----------------+------------------+    | genres TEXT                        |
                  |                       | danceability / energy / valence    |
                  |                       | tempo / acousticness REAL          |
                  | 1:N                   | duration_ms / popularity INTEGER   |
                  +---------------------->| needs_enrichment / last_enriched_at|
                                          +-----------------+------------------+
                                                            |
                                                            | 1:N
                                                            v
                                          +------------------------------------+
                                          |               PLAYS                |
                                          +------------------------------------+
                                          | id INTEGER PRIMARY KEY             |
                                          | user_id TEXT NOT NULL              |
                                          | track_uri TEXT (FK -> tracks.id)   |
                                          | timestamp INTEGER NOT NULL         |
                                          | ms_played INTEGER NOT NULL         |
                                          | reason_start / reason_end TEXT     |
                                          | platform TEXT                      |
                                          | is_skip INTEGER DEFAULT 0          |
                                          +------------------------------------+
                                          | UQ(user_id, timestamp)             |
                                          | IDX(user_id, timestamp, ms_played) |
                                          +------------------------------------+
```

* **`idx_albums_artist`**: `albums(artist COLLATE NOCASE)`
* **`idx_tracks_artist`**: `tracks(artist COLLATE NOCASE)`
* **`idx_plays_unique_event`**: `UNIQUE INDEX` on `plays(user_id, timestamp)` to prevent duplicate streams across re-uploads.
* **`idx_plays_user_timestamp_ms`**: Covering index on `plays(user_id, timestamp, ms_played)` for zero-table-scan SQL pushdown aggregations.

---

## 4. Cloudflare R2, Auth & Performance Architecture

### 4.1 Cloudflare R2 Object Storage (`BUCKET` Binding)
`spotify-vault-storage` stores raw ZIP backups and pre-computed ML results partitioned by `userId`:

```text
spotify-vault-storage/
├── backups/
│   └── ${userId}/
│       └── ...                  (Uploaded Extended Streaming History ZIP archives)
└── models/
    └── ${userId}/
        ├── personality.json     (Cached ML model outputs with trainedAt metadata)
        ├── markov.json
        └── ...
```

### 4.2 Authentication & Strict 24-Hour `sv_session` (`backend-rs/src/auth.rs`)
* **HMAC-SHA256 (`HS256`) JWT Cookie:** Upon Spotify OAuth callback (`/api/auth/callback/spotify`), the Rust Worker signs an `HS256` JWT containing the user profile and Spotify tokens and sets it in the `sv_session` cookie (`HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`, with `; Secure` on HTTPS).
* **Strict 24h Expiration:** Every request verifies `created_at + 86_400_000`, `session_expires_at`, and `exp`. Expired tokens return `SessionExpiredError` and clear `sv_session` immediately.
* **Automatic Token Refresh:** If the Spotify `access_token` is within 30 seconds of expiry during the valid 24h session, the Worker refreshes it via `https://accounts.spotify.com/api/token` and re-signs `sv_session`.

### 4.3 4-Tier Caching & 3-Way Staggered Chart Waves
1. **L1 — Hot Isolate Memory:** `thread_local!` `ISOLATE_PLAYS_CACHE` (15-minute TTL) and `RESOLVED_USER_CACHE` inside the Rust WASM isolate.
2. **L2 — Cloudflare Edge CDN Cache:** `Cache::default()` (`edge_cache_match` / `edge_cache_put`) keyed by canonical URL + `__uid`.
3. **L3 — Cloudflare R2 Read-Through:** Pre-computed ML results (`models/${userId}/${model}.json`) served with `X-Model-Cache: HIT-R2`.
4. **L4 — Cloudflare D1 SQL Pushdown & 10k-Row Batched Fallback:** SQL aggregations serve charts directly from D1; full-history fallbacks load in `10,000`-row chunks (`D1_PLAY_CHUNK_SIZE = 10_000`) with cooperative yielding (`Delay::from(Duration::from_millis(0)).await`).

On the frontend (`VaultDashboard.svelte` & `ProgressiveVaultAnalytics.svelte`), data loads in a prioritized waterfall using Svelte 5 `$effect` + `untrack()` + `AbortController`:
1. **Stage 1:** Summary KPI (`GET /api/vault/stats`)
2. **Stage 2 (40ms delay):** Top Artists & Top Tracks in parallel
3. **Stage 3 (40ms delay):** Hydrate `sessionStorage` (`sv_chart_v1_`, 10m TTL) and fetch remaining uncached charts in **staggered waves of 3 concurrent requests** (`WAVE_SIZE = 3`) via `runStaggeredQueue`.

---

## 5. REST API Endpoint Catalog

The Rust Worker registers routes under both `/api/...` (proxied from SvelteKit) and direct worker prefixes.

### 5.1 Authentication (`/api/auth/*`)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/auth/login` (`/signin/spotify`) | `GET` | Initiates Spotify OAuth 2.0 flow with CSRF `sv_oauth_state` cookie |
| `/api/auth/callback` (`/callback/spotify`) | `GET` | Exchanges OAuth code, fetches `/v1/me`, sets `sv_session` JWT cookie |
| `/api/auth/session` | `GET` | Validates `sv_session` (strict 24h), refreshes token if needed |
| `/api/auth/logout` (`/signout`) | `POST`, `GET` | Clears `sv_session` cookie |

### 5.2 Vault Database & Analytics (`/api/vault/*`)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/vault/stats` | `GET` | Summary KPI totals (`totalPlays`, `totalMsPlayed`, `firstPlayDate`, `lastPlayDate`) |
| `/api/vault/top-artists` | `GET` | Ranked top artists (`sortBy=ms\|plays`, `limit`) |
| `/api/vault/top-tracks` | `GET` | Ranked top tracks (`sortBy=ms\|plays`, `limit`) |
| `/api/vault/analytics/:chart` | `GET` | Dedicated chart endpoints: `albums`, `genres`, `velocity`, `calendar`, `discovery`, `duration`, `sessions`, `golden-hour`, `behavior` |
| `/api/vault/analytics` | `GET` | Composite analytics endpoint (`?chart=...` or full payload) |
| `/api/vault/ml` | `GET` | Runs 1 of 8 Rust ML models (`?model=...`) with R2 read-through caching |
| `/api/vault/artist-dive` (`/artist`) | `GET` | Artist deep dive, top tracks, albums, and obsession timeline |
| `/api/vault/track-dive` (`/track`) | `GET` | Track deep dive, skip/completion stats, and monthly timeline |
| `/api/vault/album-dive` (`/album`) | `GET` | Album deep dive and full ranked tracklist breakdown |
| `/api/vault/batch-ingest` | `POST` | Chunked ingestion into `artists`, `albums`, `tracks`, and `plays` (`<= 90` bind vars/stmt) |
| `/api/vault/backup-zip` | `GET`, `PUT`, `POST` | Read/write raw ZIP archives in Cloudflare R2 |
| `/api/vault/model/:modelName` | `GET`, `PUT`, `POST` | Read/write cached ML model JSON in R2 |
| `/api/vault/enrich` | `POST` | Enriches missing track/artist metadata from Spotify API |
| `/api/vault/sync-recent` | `POST` | Syncs recent Spotify playback history into D1 |
| `/api/vault/catalog-sync` | `POST` | Synchronizes catalog metadata updates |
| `/api/vault/plays` | `GET`, `DELETE` | Paginated playback log read or user play history reset |
| `/api/vault/tracks`, `/tracks/:id` | `GET`, `PUT` | Master track catalog search, read, and metadata update |
| `/api/vault/albums`, `/albums/:id` | `GET`, `POST`, `PUT` | Master album catalog read, create, and update |
| `/api/vault/artists` | `GET` | Master artist catalog listing |
| `/api/vault/health` | `GET` | D1 & R2 connectivity check |

### 5.3 Spotify Proxy & Live Telemetry (`/api/spotify/*`)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/spotify/me` | `GET` | Current Spotify user profile |
| `/api/spotify/telemetry` | `GET` | Server-calculated 6-axis taste radar and popularity matrix |
| `/api/spotify/genres` | `GET` | Live micro-genre distribution |
| `/api/spotify/top-tracks` & `/top-artists` | `GET` | Live Spotify top items |
| `/api/spotify/recently-played` | `GET` | Live recently played timeline |
| `/api/spotify/playlists` (`/playlists/create`) | `GET`, `POST` | Read user playlists or create playlist |
| `/api/spotify/player` | `GET`, `POST` | Live playback state and remote playback controls |
| `/api/spotify/track-preview`, `/artist-image`, `/album-preview` | `GET` | Point lookups for cover art, artist photos, and 30s audio previews |

### 5.4 D1 Gateway & Health (`/api/health`, `/api/query`, `/api/rest/*`)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` (`/health`) | `GET` | Worker status (`"framework": "Rust workers-rs"`) |
| `/api/query` (`/api/d1/query`, `/query`) | `POST` | Authenticated direct SQL / batch execution (`X-Secret-Key` / `X-D1-Secret`) |
| `/api/rest/:table` (`/:id`) | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | Authenticated dynamic D1 table CRUD |

---

## 6. Pure-Rust Machine Learning Intelligence Suite (`spotify-vault-compute`)

All 8 models live in [`backend-rs/crates/compute/src/ml/`](file:///backend-rs/crates/compute/src/ml) and execute across your complete listening history with local timezone awareness (`tzOffset`) and R2 read-through caching (`models-v2/`). See [`docs/ML_MODELS.md`](file:///docs/ML_MODELS.md) for full mathematical formulas, architectural rationale ("the Why"), imbalance & overfitting mitigations, evaluation metrics, and error analysis.

1. **Musical Personality & Archetype (`personality` / `personality-profiler`)** — 4-axis local-time profiler with real 30-minute session endurance and top decade detection.
2. **Artist Similarity Graph (`similarity` / `artist-similarity`)** — Session-based PPMI + Cosine Similarity network with weighted Label Propagation listening orbits.
3. **Taste Drift & Change-Point Detection (`drift` / `taste-drift`)** — Quarterly Jensen-Shannon Divergence (JSD) + Z-score taste pivot attribution.
4. **Forgotten Gems / Anomaly Rediscovery (`anomaly` / `anomaly-rediscovery`)** — Historical drop-off detector with impact-weighted ranking and Spotify playlist export.
5. **Obsession Half-Life & Burnout (`obsession` / `obsession-lifecycle`)** — Post-peak OLS exponential decay half-life estimator with calendar recency tracking.
6. **Next-Track Sequence Predictor (`markov` / `next-track`)** — 1st-order Laplace-smoothed Markov chain with data-driven session co-occurrence fallback.
7. **Skip & Fatigue Insights (`skip` / `skip-classifier`)** — Empirical Bayes Beta-Binomial smoothed skip/fatigue scoring and local time-of-day skip risk.
8. **Era Drift & Shannon Diversity (`migration` / `genre-migration`)** — Multi-year artist migration ribbons paired with Pielou normalized Shannon evenness.

---

## 7. Local Development Setup

### 7.1 Prerequisites
* **Node.js** `v20.x` or `v22.x` LTS & **pnpm** (`v10+` / `v11`)
* **Rust Toolchain** (`rustup`) with WASM target:
  ```bash
  rustup target add wasm32-unknown-unknown
  ```
* **`wasm-bindgen-cli`** (matching `wasm-bindgen` `0.2.x` in `backend-rs/Cargo.lock`):
  ```bash
  cargo install wasm-bindgen-cli
  ```
* **Spotify Developer App:** Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and add this Redirect URI:
  ```text
  http://127.0.0.1:3000/api/auth/callback/spotify
  ```

### 7.2 Configure Local Worker Secrets (`backend-rs/.dev.vars`)
Create `backend-rs/.dev.vars` (ignored by git):

```env
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
AUTH_SECRET=generate_a_32_character_random_string_here
D1_REST_SECRET=generate_a_d1_admin_secret_here
AUTH_URL=http://127.0.0.1:3000
```

### 7.3 Initialize Local D1 Schema & Install Frontend Dependencies
```bash
# 1. Initialize local D1 tables and indexes
cd backend-rs
npx wrangler d1 execute spotify-vault-db --local --file=schema.sql

# 2. Install SvelteKit frontend dependencies
cd ../frontend-svelte
pnpm install
```

### 7.4 Run Both Servers Concurrently (Two Terminals)
```bash
# Terminal 1: Start Rust Cloudflare Worker on http://127.0.0.1:8787
cd backend-rs
npx wrangler dev --port 8787

# Terminal 2: Start SvelteKit dev server on http://127.0.0.1:3000
cd frontend-svelte
pnpm dev
```
Open `http://127.0.0.1:3000` in your browser (`127.0.0.1` is enforced automatically in `+layout.svelte` to match Spotify's OAuth redirect policy).

### 7.5 Run Tests & Checks
```bash
# Pure-Rust compute & Worker auth unit tests
cd backend-rs
cargo test --workspace

# SvelteKit typecheck & production build
cd ../frontend-svelte
pnpm check
pnpm build

# End-to-end Playwright suite (from repo root)
cd ..
npx playwright test
```

---

## 8. Cloudflare Production Deployment

Deploy **`backend-rs/` first**, then **`frontend-svelte/`**, so the `BACKEND` Service Binding in `frontend-svelte/wrangler.toml` resolves to an existing `spotify-vault-worker`:

```bash
# 1. Authenticate with Cloudflare
npx wrangler login

# 2. Apply schema to remote D1 (after updating database_id in backend-rs/wrangler.toml)
cd backend-rs
npx wrangler d1 execute spotify-vault-db --remote --file=schema.sql

# 3. Upload production secrets to spotify-vault-worker
npx wrangler secret put SPOTIFY_CLIENT_ID
npx wrangler secret put SPOTIFY_CLIENT_SECRET
npx wrangler secret put AUTH_SECRET
npx wrangler secret put D1_REST_SECRET

# 4. Build WASM & deploy Rust backend worker (runs `node build-worker.mjs`)
npx wrangler deploy

# 5. Build & deploy SvelteKit frontend worker (binds `BACKEND` -> `spotify-vault-worker`)
cd ../frontend-svelte
pnpm install
pnpm build
npx wrangler deploy
```

See [`docs/DEPLOY_CLOUDFLARE_GUIDE.md`](file:///docs/DEPLOY_CLOUDFLARE_GUIDE.md) and [`docs/CLOUDFLARE_D1_R2_ARCHITECTURE.md`](file:///docs/CLOUDFLARE_D1_R2_ARCHITECTURE.md) for full resource setup and architecture details.

---

## 9. How to Download Your Extended Streaming History from Spotify

1. Open [Spotify Account Privacy](https://www.spotify.com/account/privacy/) and log in.
2. Scroll to **Download your data** and select **"Extended streaming history"**.
3. Submit the request and confirm the verification email.
4. Once Spotify emails your download link, download `my_spotify_data.zip`.
5. Navigate to `/vault` and drop `my_spotify_data.zip` directly into the upload dropzone.

---

## 10. Design System: Material Design 3 Expressive

The UI adheres strictly to [`DESIGN.md`](file:///DESIGN.md):
* **Dark Tonal Surface Ladder:** Stepped dark-moss containers (`#111412` -> `#191d1a` -> `#1d211e` -> `#272c28` -> `#323733`) with `Outline Variant` (`#404942`) hairlines.
* **Expressive Chromatics & Shape Morphing:** Primary Spring Mint (`#6de09f` / `#00522f`), Secondary Periwinkle (`#b7c4ff`), Tertiary Warm Coral (`#ffb599`), organic `28px`/`20px`/`full` radii, and spring-physics transitions (`cubic-bezier(0.34, 1.56, 0.64, 1)`).
* **Typography & Telemetry:** `Plus Jakarta Sans` headings/prose paired with `JetBrains Mono` `tabular-nums` numeric readouts.
* **No Emoticons:** All iconography uses `lucide-svelte` vector SVGs.
