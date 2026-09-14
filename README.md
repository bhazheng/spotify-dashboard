# Spotify Dashboard & Lifetime Audio Vault OS

> **A high-performance, serverless monolith audio telemetry platform and lifetime streaming intelligence vault, built with Next.js 16 (Turbopack), React 19, Cloudflare Edge (D1 SQLite + R2 Storage), OpenNext, and Server-Side Machine Learning Intelligence.**

---

## 1. System Architecture Topology

![System Architecture](./docs/architecture.svg)

The application follows a **Modern Serverless Monolith Architecture** deployed on Cloudflare Workers using OpenNext (`@opennextjs/cloudflare`):
* **Frontend Presentation Tier (`src/components/`, `src/app/`):** Gruvbox Flat Glass OS design system, viewport-triggered lazy loading with `IntersectionObserver`, and instant 0ms session persistence via `localStorage` and `IndexedDB`.
* **Server REST API Tier (`src/app/api/`, `src/server/`):** 100% server-side execution, RFC-compliant standardized `RestResponse` envelope, single-flight deduplicated analytics caching, and exponential backoff Spotify API rate limiter.
* **Database & Storage Tier (Cloudflare D1 + R2):** High-speed SQLite relational database (`worker/schema.sql`) with strict primary/foreign key cascading integrity, composite covering indexes, and user-partitioned R2 object storage.
* **Machine Learning Intelligence Tier (`src/server/ml/`):** 9 server-side statistical and machine learning services executed on demand with server-side LRU memory caching.
* **Autonomous Worker & D1-REST Gateway (`worker/src/`):** Independent Cloudflare Worker providing direct authenticated SQL `/query` and `/rest/:table` batch APIs with 400-query chunking.

---

## 2. Relational Database Schema & Data Dictionary

The Cloudflare D1 SQL database (`worker/schema.sql`) enforces strict relational integrity with `PRAGMA foreign_keys = ON`, cascade rules, and indexing standardized on the 22-character Spotify Web API ID format (`GET /{type}/{id}`).

### 2.1 Entity Relationship Diagram

```text
+------------------------------------+
|              ARTISTS               |  (Parent Entity)
+------------------------------------+
| name TEXT PRIMARY KEY              |
| id TEXT (22-char Spotify ID)       |
| total_ms_played INTEGER            |
| total_plays INTEGER                |
| genres TEXT                        |
| image_url TEXT                     |
| spotify_uri TEXT                   |
| followers INTEGER                  |
| popularity INTEGER                 |
+-----------------+------------------+
                  | 1:N
                  +----------------------------------+
                  |                                  |
                  v                                  v
+------------------------------------+    +------------------------------------+
|               ALBUMS               |    |               TRACKS               |
+------------------------------------+    +------------------------------------+
| id TEXT PRIMARY KEY                |    | id TEXT PRIMARY KEY (22-char ID)   |
| spotify_id TEXT                    |    | spotify_id TEXT                    |
| spotify_uri TEXT                   |    | spotify_uri TEXT                   |
| name TEXT                          |    | name TEXT                          |
| artist TEXT (FK -> artists.name)   |    | artist TEXT (FK -> artists.name)   |
| total_ms_played INTEGER            |    | album_id TEXT (FK -> albums.id)    |
| total_plays INTEGER                |    | album_name TEXT                    |
| image_url TEXT                     |    | album_image_url TEXT               |
| release_date TEXT                  |    | audio_preview_url TEXT             |
+-----------------+------------------+    | genres TEXT                        |
                  |                       | danceability REAL                  |
                  |                       | energy REAL                        |
                  |                       | valence REAL                       |
                  |                       | tempo REAL                         |
                  | 1:N                   | acousticness REAL                  |
                  +---------------------->| duration_ms INTEGER                |
                                          | popularity INTEGER                 |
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
                                          | reason_start TEXT                  |
                                          | reason_end TEXT                    |
                                          | platform TEXT                      |
                                          | is_skip INTEGER                    |
                                          +------------------------------------+
                                          | UQ(user_id, track_uri, timestamp)  |
                                          +------------------------------------+
```

### 2.2 Table Specifications

#### 1. `artists` Table (Global Master Catalog)
* **Primary Key:** `name TEXT` (Canonical artist name)
* **Spotify ID:** `id TEXT` (22-character unique Spotify Artist ID e.g. `7Ln80tUS6He07XvHI8qqHH`)
* **Indexes:** `idx_artists_id`, `idx_artists_spotify_uri`, `idx_artists_plays`, `idx_artists_ms`

#### 2. `albums` Table (Global Master Catalog)
* **Primary Key:** `id TEXT` (Canonical composite key `${name}:::${artist}` or 22-char Spotify Album ID)
* **Foreign Key:** `artist TEXT REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE`
* **Spotify ID:** `spotify_id TEXT` (22-character Spotify Album ID e.g. `4aawyAB9vmqN3uQ7FjRGTy`)
* **Indexes:** `idx_albums_spotify_id`, `idx_albums_artist`

#### 3. `tracks` Table (Global Master Catalog)
* **Primary Key:** `id TEXT` (22-character Spotify Track ID e.g. `0JBq4P9Jpp37F1PteCgGL1` or local hash)
* **Foreign Keys:**
  * `artist TEXT REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE`
  * `album_id TEXT REFERENCES albums(id) ON UPDATE CASCADE ON DELETE SET NULL`
* **Spotify ID:** `spotify_id TEXT` (22-character Spotify Track ID)
* **Indexes:** `idx_tracks_spotify_id`, `idx_tracks_artist`, `idx_tracks_album_id`, `idx_tracks_enrichment`

#### 4. `plays` Table (User-Scoped Playback History)
* **Primary Key:** `id INTEGER PRIMARY KEY AUTOINCREMENT`
* **User Partitioning:** `user_id TEXT NOT NULL`
* **Foreign Key:** `track_uri TEXT REFERENCES tracks(id) ON UPDATE CASCADE ON DELETE CASCADE`
* **De-duplication Constraint:** `UNIQUE(user_id, track_uri, timestamp)` (prevents duplicate streams if ZIP is re-uploaded)
* **Covering Indexes:**
  * `idx_plays_user_timestamp`: `(user_id, timestamp)`
  * `idx_plays_user_track`: `(user_id, track_uri)`
  * `idx_plays_covering_analytics`: `(user_id, timestamp, track_uri, ms_played)` (enables zero-table-scan index-only queries)

---

## 3. Cloudflare R2 Object Storage Structure

Cloudflare R2 (`spotify-vault-storage`) stores raw archives, compressed datasets, and serialized machine learning weights partitioned by `userId`:

```text
spotify-vault-storage/
├── backups/
│   └── ${userId}/
│       ├── latest_spotify_vault.zip       (Master latest deduplicated raw archive)
│       └── ${timestamp}_my_spotify_data.zip (Timestamped historical snapshot)
└── models/
    └── ${userId}/
        ├── markov_matrix.json             (Trained Bayesian transition probabilities)
        ├── kmeans_centroids.json          (Trained clustering centroid coordinates)
        └── skip_classifier_weights.json   (Personalized Z-score fatigue thresholds)
```

---

## 4. 100% Server-Side Data Ingestion Pipeline

When `my_spotify_data.zip` is uploaded via the UI:

```text
[User Drops my_spotify_data.zip]
               │
               ▼ (Single Multi-Part POST with Real-Time Progress Indicator)
     POST /api/vault/ingest-zip (or local IndexedDB batch)
               │
   ┌───────────┴────────────────────────────────────────┐
   │ 100% SERVER-SIDE / WORKER EDGE EXECUTION           │
   │                                                    │
   │ 1. Stream raw ZIP backup directly to Cloudflare R2 │
   │ 2. Unpack JSON chunks in Node.js / V8 memory       │
   │ 3. PreprocessingService sanitizes records:         │
   │    - Validates required metadata                   │
   │    - Normalizes 22-char Spotify IDs & URIs         │
   │    - Converts ISO dates to Unix integer timestamps │
   │    - Preserves all streams (including micro-skips) │
   │ 4. Hierarchical D1 batch ingestion:               │
   │    - Step 1: Insert Artists (Parent)               │
   │    - Step 2: Insert Albums (Child of Artists)      │
   │    - Step 3: Insert Tracks (Child of Albums)       │
   │    - Step 4: Insert Plays (Child of Tracks)        │
   │ 5. Execute PRAGMA optimize for query planning      │
   │ 6. Return computed initial summary payload         │
   └────────────────────────────────────────────────────┘
```

---

## 4.1. Dual-Plane Architecture & Edge Performance

The platform enforces a **Dual-Plane Architectural Separation** to ensure maximum tenant data privacy, sub-millisecond execution, and administrative automation:

1. **User Data Plane (`/api/vault/*`, `/api/spotify/*`):**
   - Direct, in-process Cloudflare Worker execution via native SQLite binding (`c.env.DB`) with 0 subrequests consumed and sub-millisecond latency.
   - User-scoped multi-tenancy enforced at the database boundary via NextAuth OAuth 2.0 PKCE session tokens (`WHERE p.user_id = ?`).
   - Dedicated chart-by-chart REST endpoints backed by **D1 SQL Pushdown Aggregations** (< 1MB isolate RAM, zero table-scans).
2. **System Control Plane (`d1-secret-rest`: `/api/query`, `/rest/:table`):**
   - High-privilege SQL & dynamic table CRUD gateway protected by `X-Secret-Key` / `D1_REST_SECRET`.
   - Used strictly by automated CI/CD schema migration scripts (`scripts/apply-d1-schema.mjs`) and backup jobs (`.github/workflows/export-data.yml`).
   - Never exposed or required by browser clients, eliminating credential leakage.
3. **D1 SQL Pushdown Aggregation:** Velocity, Golden Hour 24h clock, Behavior, Duration bins, Top Albums, and Calendar activity are grouped and calculated directly within SQLite using covering indexes (`idx_plays_user_timestamp_ms`), returning tens of rows instead of pulling 120,000 raw records into V8 heap memory.
4. **Cloudflare R2 Machine Learning Persistence:** Trained weights for all 9 models are cached read-through in Cloudflare R2 (`models/${userId}/${model}.json`), enabling instant < 15ms retrieval on repeat visits.
5. **Short-lived Promise Deduplication:** In-flight queries to `D1Client` for the same user ID are deduplicated at runtime to prevent cache stampedes during concurrent charting endpoint fetches.
6. **Client-Side Live Overlays:** Widgets such as the Now Playing Bar, Playlists, and Top Lists first attempt to directly fetch from `api.spotify.com` from the browser if a fresh OAuth access token is cached locally. Only on a 401 Unauthorized do they fall back to the `/api/spotify/...` Next.js proxy route to silently rotate the refresh token.
---

## 5. REST API Endpoint Catalog

All routes return standardized `RestResponse` JSON envelopes with semantic HTTP status codes.

### 5.1 Vault Database & Analytics API (`/api/vault/*`)

| Endpoint | Method | Description | Caching Tier |
| :--- | :--- | :--- | :--- |
| `/api/vault/stats` | `GET` | Instant summary KPI totals (`totalPlays`, `totalMsPlayed`, `minDate`, `maxDate`) | Edge CDN & Memory (30m) |
| `/api/vault/top-artists` | `GET` | Dedicated top artists endpoint (ranked by `ms` or `plays`) with cover artwork | Edge CDN & Memory (30m) |
| `/api/vault/top-tracks` | `GET` | Dedicated top tracks endpoint (ranked by `ms` or `plays`) with audio previews | Edge CDN & Memory (30m) |
| `/api/vault/analytics/velocity` | `GET` | Dedicated Monthly Velocity Barometer chart dataset | Edge CDN & Memory (24h) |
| `/api/vault/analytics/calendar` | `GET` | Dedicated Calendar Streak Heatmap and daily activity dataset | Edge CDN & Memory (24h) |
| `/api/vault/analytics/duration` | `GET` | Dedicated Track Duration Spectrum & bin distribution | Edge CDN & Memory (24h) |
| `/api/vault/analytics/sessions` | `GET` | Dedicated Listening Session Analyzer & marathon metrics | Edge CDN & Memory (24h) |
| `/api/vault/analytics/discovery` | `GET` | Dedicated Discovery vs. Comfort Zone exploration curve | Edge CDN & Memory (24h) |
| `/api/vault/analytics/golden-hour` | `GET` | Dedicated Circular Golden Hour Clock 24h radar polygon | Edge CDN & Memory (24h) |
| `/api/vault/analytics/behavior` | `GET` | Dedicated Listening Behavior Breakdown (skips, completions, platforms) | Edge CDN & Memory (24h) |
| `/api/vault/analytics/albums` | `GET` | Dedicated Top Albums Gallery & ranked playtime breakdown | Edge CDN & Memory (24h) |
| `/api/vault/analytics/genres` | `GET` | Dedicated Top Genres Spectrum & dominant category share | Edge CDN & Memory (24h) |
| `/api/vault/analytics` | `GET` | Root composite analytics handler (supports `?chart=...` filter or full payload) | Edge CDN & Memory (24h) |
| `/api/vault/ml` | `GET` | Executes on-demand Machine Learning model (`kmeans`, `markov`, `skip`, `personality`, `anomaly`, `obsession`, `capsule`, `migration`, `galaxy`) | Edge CDN & Memory (24h) |
| `/api/vault/artist-dive` | `GET` | Artist deep dive details, top 20 tracks, top albums, and obsession timeline | Edge CDN & Memory (1h) |
| `/api/vault/track-dive` | `GET` | Track deep dive details, first/last play dates, skips, completions, and monthly curve | Edge CDN & Memory (1h) |
| `/api/vault/album-dive` | `GET` | Album deep dive details, full ranked tracklist breakdown, and monthly progression | Edge CDN & Memory (1h) |
| `/api/vault/enrich` | `POST` | Background catalog enrichment runner fetching missing metadata from Spotify API | No Cache (Queue) |
| `/api/vault/health` | `GET` | Database connectivity, health check, and table row counts | Direct |
| `/api/vault/tracks` | `GET` | Master catalog track search and list | Edge CDN & Memory (5m) |
| `/api/vault/tracks/[id]` | `GET`, `PUT` | Read single track details or update enrichment metadata | Edge CDN & Memory (24h) |
| `/api/vault/artists` | `GET` | Master catalog artists list | Edge CDN & Memory (5m) |
| `/api/vault/albums` | `GET`, `POST` | Master catalog albums list or create new album entry | Edge CDN & Memory (5m) |
| `/api/vault/albums/[id]` | `GET`, `PUT` | Read single album details or update cover image | Edge CDN & Memory (24h) |
| `/api/vault/plays` | `GET` | Filtered user playback history logs with cursor pagination | Edge CDN & Memory (30m) |

### 5.2 Spotify Proxy & Live Telemetry API (`/api/spotify/*`)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/spotify/telemetry` | `GET` | Server-calculated 6-point acoustic radar polygon and popularity matrix |
| `/api/spotify/genres` | `GET` | Server-calculated micro-genre spectrum distribution and artist weights |
| `/api/spotify/top-tracks` | `GET` | Live current top tracks from Spotify Web API |
| `/api/spotify/top-artists` | `GET` | Live current top artists from Spotify Web API |
| `/api/spotify/recently-played` | `GET` | Live recently played timeline |
| `/api/spotify/playlists` | `GET` | User curated and followed playlists |
| `/api/spotify/player` | `GET`, `POST` | Real-time playback state and playback remote controls (play, pause, next, prev) |
| `/api/spotify/track-preview` | `GET` | 22-char Spotify Track ID point lookup for cover art and 30s audio preview |
| `/api/spotify/artist-image` | `GET` | 22-char Spotify Artist ID point lookup for HD photo and follower counts |
| `/api/spotify/album-preview` | `GET` | 22-char Spotify Album ID point lookup for vinyl artwork and release metadata |

### 5.3 D1 Gateway & Batch REST API (`/query`, `/api/d1/query`, `/rest/*`)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/query` / `/api/d1/query` | `POST` | Direct SQL query and batch statement execution protected by `X-Secret-Key` / `X-D1-Secret` |
| `/rest/:table` | `GET`, `POST` | Dynamic CRUD operations with limit, offset, filter, and ordering |
| `/rest/:table/:id` | `GET`, `PUT`, `DELETE` | Point record CRUD by primary key ID |

---

## 6. Machine Learning Intelligence Suite

The platform includes **9 statistical and machine learning models** executed server-side on demand:

1. **Musical Personality & MBTI Profiler (`PersonalityProfilerService`):**
   * Multi-dimensional psychological audio classifier decoding auditory archetypes (*The Midnight Devotee*, *The Hyper-Genre Nomad*, *The Album Purist*).
2. **Time-Travel Sound Capsule Generator (`SoundCapsuleService`):**
   * Reconstructs the definitive 15-track acoustic atmosphere of selected historical years with vibe themes.
3. **Anomaly Rediscovery Engine (`AnomalyRediscoveryService`):**
   * Isolation outlier algorithm identifying once-obsessed songs that were abruptly abandoned (*Cold Turkey* vs *Buried Treasure*).
4. **Obsession Lifecycle & Burnout Predictor (`ObsessionLifecycleService`):**
   * Half-life exponential decay model mapping track hyper-fixation curves versus listener fatigue.
5. **Markov Chain Next-Track Predictor (`MarkovService`):**
   * Transition probability matrix with Bayesian Dirichlet smoothing predicting sequence transitions between songs.
6. **Deep Skip & Fatigue Classifier (`SkipClassifierService`):**
   * Supervised multi-class skip classifier with adaptive Z-score thresholding detecting artist listening fatigue and time-of-day restlessness.
7. **Musical DNA & Genre Migration Flow (`GenreMigrationService`):**
   * Multi-year tracking of dominant acoustic universe shifts and sonic diversity metrics.
8. **Context Lifestyle Clusterer (`KMeansService`):**
   * Unsupervised K-Means clustering ($k=4$) categorizing streams into lifestyle patterns (*Deep Focus*, *Nocturnal Odyssey*, *Weekend Vitality*, *Daily Commute*).
9. **Taste Evolution Galaxy (`TasteEvolutionService`):**
   * 2D dimensional taste reduction mapping multi-year sonic trajectory through acoustic space coordinates.

---

## 7. Local Development Setup

### 7.1 Prerequisites
* **Node.js**: `v20.x` or `v22.x` LTS (`node -v`)
* **Package Manager**: `pnpm` (`v9.x` or `v11.x`)
* **Spotify Developer Account**: Create an application in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

### 7.2 Environment Configuration
Copy the template [`.env.example`](file:///.env.example) to `.env.local`:

```bash
cp .env.example .env.local
```

Configure the environment variables in `.env.local`:

```env
# NextAuth / Auth.js
AUTH_SECRET=your_32_character_secret_key_here
NEXTAUTH_URL=http://127.0.0.1:3000

# Spotify OAuth Application Credentials
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret

# Local Cloudflare Miniflare Worker Endpoint
NEXT_PUBLIC_WORKER_URL=http://127.0.0.1:8787
```

In your Spotify Developer Dashboard App settings, add the Redirect URI:
```text
http://127.0.0.1:3000/api/auth/callback/spotify
```

### 7.3 Install Dependencies
```bash
pnpm install
```

### 7.4 Initialize Local D1 Database
Executes `worker/schema.sql` to initialize local tables and covering indexes:
```bash
pnpm run init:d1
```

### 7.5 Start Development Environment
Runs Next.js (`http://127.0.0.1:3000`) and the Cloudflare Miniflare Worker (`http://127.0.0.1:8787`) concurrently:
```bash
pnpm run dev
```

### 7.6 Run Playwright E2E Tests
```bash
npx playwright test
```

---

## 8. How to Download Your Extended Streaming History from Spotify

To unlock lifetime Vault analytics and all 9 Machine Learning models:

1. **Open Spotify Privacy Settings:**
   * Go to the [Spotify Account Privacy](https://www.spotify.com/account/privacy/) page and log in.
2. **Scroll to Download your data:**
   * Locate the **Download your data** section.
3. **Select "Extended streaming history":**
   * Check the box for **"Extended streaming history"** (contains complete timestamped playback logs from account inception).
4. **Submit Data Request:**
   * Click **Request data** and confirm the verification email sent by Spotify.
5. **Download Archive:**
   * When notified by Spotify via email (typically within a few days), download the `my_spotify_data.zip` file.
6. **Upload to Vault:**
   * Open the `/vault` page and drop `my_spotify_data.zip` directly into the upload container.

---

## 9. Automated CI/CD Deployment via GitHub Actions

This repository includes pre-configured GitHub Actions workflows:

1. **`.github/workflows/deploy.yml`**:
   * Runs TypeScript type checking (`tsc --noEmit`).
   * Configures multi-path incremental build cache for Next.js Turbopack and pnpm store.
   * Auto-provisions the production D1 database ID.
   * Executes database schema migrations using `scripts/apply-d1-schema.mjs` and `worker/schema.sql`.
   * Injects production environment secrets into `wrangler.toml [vars]`.
   * Builds and deploys the OpenNext Serverless Monolith to Cloudflare Workers via `cloudflare/wrangler-action@v3`.

2. **`.github/workflows/export-data.yml`**:
   * Manual workflow dispatch to export and download D1 SQL tables and R2 storage bucket manifests as a downloadable artifact.

### 9.1 Required GitHub Repository Secrets
In GitHub (`Settings` -> `Secrets and variables` -> `Actions`), configure:
* `CLOUDFLARE_API_TOKEN`: Cloudflare API token with Workers and D1 edit permissions.
* `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.
* `CLOUDFLARE_D1_DATABASE_ID`: (Optional) Custom D1 database UUID.
* `SPOTIFY_CLIENT_ID`: Spotify application client ID.
* `SPOTIFY_CLIENT_SECRET`: Spotify application client secret.
* `AUTH_SECRET`: Secret key for JWT encryption.
* `NEXTAUTH_URL`: Canonical production URL (e.g. `https://spotify-dashboard.bhazheng.workers.dev`).
* `NEXT_PUBLIC_WORKER_URL`: Canonical production URL.

---

## 10. Design System: Gruvbox Flat Glass OS

The user interface follows the **Gruvbox Flat Glass OS** design system detailed in [`DESIGN.md`](file:///DESIGN.md):
* **Flat Frosted Translucency:** Frosted acrylic panes (`backdrop-blur-md` to `backdrop-blur-lg`) with hairline specular borders (`rgba(235, 219, 178, 0.08)`).
* **Solid Flat Pills:** High-contrast solid-filled badge and toggle components (`#fabd2f` active with `#282828` text) with zero colored glow shadows on card containers.
* **Pro-Audio Telemetry Deck:** Monospaced data readouts, 60 FPS hardware-accelerated animations, and responsive bento grid layouts.
* **Strict Iconography:** 100% clean vector SVG icons (Lucide) with zero emoticons.

