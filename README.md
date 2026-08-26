# Spotify Dashboard & Lifetime Audio Vault OS

> **A high-performance, modular monolith audio telemetry platform and lifetime streaming intelligence vault, built with Next.js 16 (Turbopack), React 19, Cloudflare Edge (D1 + R2), and Browser-Accelerated Machine Learning.**

---

## Architecture Topology

![System Architecture](./docs/architecture.svg)

---

## Architectural Highlights

* **Clean Modular Monolith Architecture:**
  * **Server API Tier (`src/server/`):** Zero-allocation single-pass analytics engine (`AnalyticsService`), server-side ML model evaluators, and strict OAuth2 Spotify API rate-limiting proxy with exponential backoff.
  * **Client View Presenters (`src/components/`, `src/app/`):** Liquid acrylic glassmorphism interface, solid-filled Gruvbox design system, and sub-millisecond in-memory cache querying.
  * **Shared DTO Contracts (`src/shared/`):** Isomorphic TypeScript type definitions guaranteeing 100% end-to-end type safety.
* **100% RESTful API Standards:**
  * Strict resource-oriented routing (`/api/vault/*` and `/api/spotify/*`), semantic HTTP verbs, standardized `RestResponse` envelope with RFC 7807 error formatting, and automated `Cache-Control` header negotiation.
* **Local-First Cloudflare Edge Tier (D1 + R2):**
  * Offline-first storage powered by local **IndexedDB** in the browser, seamlessly mirrored to **Cloudflare D1 (Serverless SQLite)** and **Cloudflare R2 (Raw Dataset Storage)** via a local Miniflare worker (`http://127.0.0.1:8787`).
* **Automatic Local Timezone Synchronization:**
  * Client sends `offsetMinutes` to backend routes, ensuring calendar streak heatmaps, polar clocks, and monthly barometers accurately match the user's real wall-clock time.
* **Progressive Sequential Staggered Loading:**
  * Staged cascading rendering pipeline preventing frame drops and CPU spikes by gracefully rendering datasets one by one down the viewport.

---

## Key Features

### 1. Dual-Mode Statistical Analytics (Plays vs Hours)
All statistical charts support seamless toggling between **Total Stream Plays** and **Hours Listened**:
* **Monthly Listening Velocity & Peak Barometer:** Tracks historical streaming volume, benchmark averages, and all-time high peaks.
* **Top Genres & Sound Spectrum (Vault Edition):** Multi-segmented horizontal distribution bars, dominant sound anchors, and ranked subgenre diversity.
* **365-Day Daily Activity Matrix:** GitHub-style daily calendar heatmap with active streak counters and busiest days.
* **Discovery vs. Comfort Zone:** Dual-area chart separating brand-new music exploration from familiar comfort rotations.
* **Track Duration Spectrum:** Granular histogram breaking down song lengths from bite-sized tracks to epic marathons.
* **Listening Session Analyzer:** Classifies listening habits into *Quick Bursts (<15m)*, *Commute (15-45m)*, *Deep Flow (45m-2h)*, and *Marathon Binges (>2h)*.
* **24-Hour Polar Clock & Golden Hour:** Radial clock identifying peak daily listening hours.
* **Listening Behavior & Ecosystem:** Completion rate vs skip breakdown, hardware/OS distribution.

### 2. Machine Learning & Behavioral Intelligence Suite
* **Musical Personality & MBTI Profiler:** Multi-dimensional psychological audio classifier decoding auditory archetypes (*The Midnight Devotee*, *The Hyper-Genre Nomad*, *The Album Purist*).
* **Time-Travel Sound Capsule Generator:** Reconstructs the definitive 15-track acoustic atmosphere of past years (*2020–2024*).
* **Anomaly Rediscovery Engine:** Isolation outlier algorithm excavating once-obsessed songs abruptly abandoned.
* **Obsession Lifecycle & Burnout Predictor:** Half-life exponential decay model mapping track hyper-fixation vs burnout.
* **Markov Chain Next-Track Predictor:** Predicts the mathematically most probable next song from historical transition matrices.
* **Deep Skip & Fatigue Classifier:** Identifies high-fatigue artists and calculates skip risk.
* **Musical DNA & Genre Migration Flow:** Visualizes the multi-year drift of dominant acoustic universes.
* **Context Lifestyle Clusterer:** Unsupervised K-Means clustering of daily routines.

### 3. Deep-Dive Modals with 30s Audio Previews
* **Artist Deep Dive:** Top 15 tracks, top 10 albums, historical obsession curves, and Spotify profile enrichment.
* **Track Deep Dive:** Exact first & latest play timestamps, skip rates, platform breakdowns, monthly curves, and **official 30-second Spotify audio previews**.
* **Album Deep Dive:** Full album tracklist ranked by your most-played songs and vinyl disc graphics.

---

## Tech Stack

* **Frontend:** Next.js 16 (App Router + Turbopack), React 19, Tailwind CSS v4, Motion (Framer Motion), Recharts 3, Lucide Icons.
* **Backend:** Next.js Server Route Handlers, Node.js V8 In-Memory Single-Pass Engine.
* **Edge & Cloud Tier:** Cloudflare Workers, Cloudflare D1 (SQLite), Cloudflare R2 Object Storage, Miniflare/Wrangler.
* **Auth & Data:** NextAuth.js v5 (Spotify OAuth 2.0 PKCE with auto-refresh token rotation), IndexedDB (`idb`), JSZip.

---

## Local Development Setup

### 1. Prerequisites
* **Node.js**: `v20.x` or later (`node -v`)
* **Package Manager**: `pnpm` (`v9.x` or later)
* **Spotify Developer Account**: Create an application at the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

### 2. Environment Configuration
Create a `.env.local` file in the root directory:

```env
# NextAuth / Auth.js
AUTH_SECRET=your_nextauth_secret_key_here
NEXTAUTH_URL=http://127.0.0.1:3000

# Spotify OAuth Application Credentials
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret

# Local Cloudflare Worker Endpoint
NEXT_PUBLIC_WORKER_URL=http://127.0.0.1:8787
```

In your Spotify Developer Dashboard App settings, add the Redirect URI:
```text
http://127.0.0.1:3000/api/auth/callback/spotify
```

### 3. Install Dependencies
```bash
pnpm install
```

### 4. Initialize Local D1 Database
Creates local tables for tracks, plays, artists, and albums in SQLite:
```bash
pnpm run init:d1
```

### 5. Run Unified Development Environment
Runs Next.js (`http://127.0.0.1:3000`) and Cloudflare Worker (`http://127.0.0.1:8787`) concurrently:
```bash
pnpm run dev
```

---

## How to Request Your Lifetime Extended Streaming History from Spotify

To unlock the full power of the Lifetime Vault and the 8 Machine Learning models, you need your official **Extended Streaming History** from Spotify. Follow these simple steps:

1. **Open Spotify Privacy Settings:**
   * Go to the [Spotify Account Privacy](https://www.spotify.com/account/privacy/) page and log in.
2. **Navigate to Download your data:**
   * Scroll down to the **Download your data** section.
3. **Select "Extended streaming history":**
   * **Important:** Check the box for **"Extended streaming history"** (do NOT just request the standard account data, as standard data only covers the last 1 year, while Extended history covers from day 1 of your account creation).
4. **Submit Data Request:**
   * Click **Request data**.
   * Spotify will send a confirmation link to your email. Open your email and click the confirmation link to authorize the request.
5. **Download Your Archive:**
   * In a few days, Spotify will email you when the archive is ready. Download the `my_spotify_data.zip` file.
6. **Drop into Spotify Vault:**
   * Open the `/vault` page in your browser and drag & drop the `my_spotify_data.zip` file directly into the upload area!

---

## Production Deployment Tutorial

This project follows a decoupled multi-tier production architecture:
1. **Edge Tier (Cloudflare Workers + D1 SQLite + R2 Storage):** Handles serverless database ingestion, SQL query aggregations, and raw ZIP backup storage.
2. **Web & API Tier (Next.js 16 on Vercel or Cloudflare Pages):** Serves the responsive React 19 UI, handles OAuth PKCE authentication, and executes zero-allocation Node.js V8 analytics.

---

### Phase 1: Spotify Developer App Configuration

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and log in.
2. Click **Create App** and fill in the application details:
   * **App Name:** `Spotify Analytics Dashboard`
   * **App Description:** `Personal lifetime music intelligence and telemetry vault`
   * **Redirect URIs:** Add both your local and production callback URLs:
     ```text
     http://127.0.0.1:3000/api/auth/callback/spotify
     https://your-production-domain.com/api/auth/callback/spotify
     ```
   * **Which API/SDKs are you planning to use?** Check **Web API**.
3. Save the changes, go to **Settings**, and note down:
   * **Client ID**
   * **Client Secret**

---

### Phase 2: Cloudflare Edge Backend Deployment (D1 + R2 + Worker)

You can deploy the Cloudflare edge tier using either the Web Dashboard GUI or the Wrangler CLI.

#### Option A: Web Dashboard (GUI Method)

1. **Create D1 SQL Database:**
   * Log in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) and select your account.
   * In the left sidebar, navigate to **Storage & Databases** -> **D1 SQL Database**.
   * Click **Create database** -> Enter name: `spotify-vault-db` -> Click **Create**.
   * Open the newly created database, go to the **Console** tab.
   * Copy the entire SQL content from `worker/schema.sql` in this project repository, paste it into the console, and click **Execute**.
   * On the database overview page, copy the **Database ID** (UUID format).

2. **Create R2 Object Storage Bucket:**
   * In the left sidebar, navigate to **Storage & Databases** -> **R2 Object Storage**.
   * Click **Create bucket** -> Enter name: `spotify-vault-storage`.
   * Click **Create bucket** with default settings.

3. **Create and Deploy Worker:**
   * In the left sidebar, navigate to **Compute (Workers)** -> **Workers & Pages**.
   * Click **Create application** -> Under the **Workers** tab, click **Create Worker**.
   * Enter worker name: `spotify-vault-worker` -> Click **Deploy**.
   * After the initial placeholder is deployed, click **Edit code** or open the Worker details.
   * Go to **Settings** -> **Bindings**.
   * Click **Add binding** -> Select **D1 database binding**:
     * Variable name: `DB`
     * D1 database: `spotify-vault-db`
   * Click **Add binding** -> Select **R2 bucket binding**:
     * Variable name: `BUCKET`
     * R2 bucket: `spotify-vault-storage`
   * Click **Save and Deploy**.
   * Copy your public Worker URL (e.g. `https://spotify-vault-worker.your-subdomain.workers.dev`).

---

#### Option B: Wrangler CLI Method

1. Authenticate with Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Create the production D1 database:
   ```bash
   npx wrangler d1 create spotify-vault-db
   ```
   *Copy the output `database_id`.*
3. Create the production R2 bucket:
   ```bash
   npx wrangler r2 bucket create spotify-vault-storage
   ```
4. Update `worker/wrangler.toml` with your remote database ID:
   ```toml
   name = "spotify-vault-worker"
   main = "src/index.ts"
   compatibility_date = "2024-09-01"

   [[d1_databases]]
   binding = "DB"
   database_name = "spotify-vault-db"
   database_id = "PASTE_YOUR_D1_DATABASE_ID_HERE"

   [[r2_buckets]]
   binding = "BUCKET"
   bucket_name = "spotify-vault-storage"
   ```
5. Execute the database schema migration on the remote D1 instance:
   ```bash
   npx wrangler d1 execute spotify-vault-db --remote --file=worker/schema.sql --config worker/wrangler.toml
   ```
6. Deploy the Worker code:
   ```bash
   npx wrangler deploy --config worker/wrangler.toml
   ```
   *Note down the deployed Worker URL.*

---

#### Option C: Automated CI/CD & Data Export Workflows via GitHub Actions

This repository includes pre-configured GitHub Actions workflows:
1. **`.github/workflows/deploy.yml`**: Automatically builds and deploys Next.js (Cloudflare Pages) and the Worker (D1/R2) on every `git push` to `main`.
2. **`.github/workflows/export-data.yml`**: Manual trigger workflow to export and download Cloudflare D1 SQL tables and R2 storage bucket manifests directly to your computer as a downloadable artifact.

#### How to Export & Download D1 / R2 Data via GitHub Actions:
1. Go to your GitHub repository -> Click the **Actions** tab.
2. Select **Export Data - Pull Cloudflare D1 & R2** in the left workflow list.
3. Click the **Run workflow** button.
4. Once completed, scroll to the **Artifacts** section at the bottom of the run and download `spotify-vault-d1-r2-export-*.zip`!

---

### Phase 3: Next.js Frontend Deployment

#### Deploying to Vercel (Recommended)

1. Push your repository to GitHub, GitLab, or Bitbucket.
2. Go to [Vercel](https://vercel.com/) and click **Add New Project**.
3. Import your repository and configure the project settings:
   * **Framework Preset:** Next.js
   * **Root Directory:** `./`
   * **Build Command:** `pnpm run build`
   * **Install Command:** `pnpm install`
4. Expand **Environment Variables** and add all 5 required production variables:

   | Variable Name | Description | Example Value |
   | :--- | :--- | :--- |
   | `AUTH_SECRET` | NextAuth encryption secret (generate via `openssl rand -hex 32`) | `a8f94b19283e74c8b201a49f8231...` |
   | `NEXTAUTH_URL` | Canonical public URL of your production frontend | `https://spotify.yourdomain.com` |
   | `SPOTIFY_CLIENT_ID` | Spotify Developer App Client ID | `4c82b9a710e44f83b...` |
   | `SPOTIFY_CLIENT_SECRET` | Spotify Developer App Client Secret | `91e84a20b83f...` |
   | `NEXT_PUBLIC_WORKER_URL` | Public production URL of your Cloudflare Worker | `https://spotify-vault-worker.your-subdomain.workers.dev` |

5. Click **Deploy**.
6. Once deployed, verify your production domain and ensure the exact URL `https://your-production-domain.com/api/auth/callback/spotify` is added to your Spotify Developer App settings.

---

#### Deploying to Self-Hosted Node.js / Docker Server

1. Build the production application bundle:
   ```bash
   pnpm run build
   ```
2. Start the production standalone server:
   ```bash
   pnpm run start
   ```
3. Set up a reverse proxy (e.g. NGINX or Caddy) with SSL termination pointing to `http://127.0.0.1:3000`.

---

### Phase 4: Post-Deployment Verification Checklist

* [ ] **OAuth Authentication:** Click **Connect with Spotify** on the production site. Verify that OAuth redirects correctly and logs in without session errors.
* [ ] **Edge Health Check:** Visit `https://your-production-domain.com/api/vault/health`. Verify that response returns `{ "status": "ok", "edge": "Cloudflare Workers + D1 + R2 Local Active" }`.
* [ ] **Live Telemetry:** Check that Top Tracks, Top Artists, and Now Playing bar update with real-time account data.
* [ ] **Vault ZIP Ingestion:** Upload an extended streaming history JSON or ZIP in `/vault`. Verify that data parses cleanly into local IndexedDB and syncs to Cloudflare D1.
* [ ] **Audio Previews:** Click any song in Top Tracks or deep-dive modals to verify that the 30-second audio preview player functions smoothly over HTTPS.

---

## REST API Reference

### Vault & Analytics Endpoints (`/api/vault/*`)
| Method | Endpoint | Description | Cache Directive |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/vault/analytics` | Computes full single-pass multi-metric analytics | `private, max-age=60` |
| `POST` | `/api/vault/ml` | Executes specified Machine Learning model | `private, max-age=60` |
| `POST` | `/api/vault/artist-dive` | Calculates deep-dive data for an artist | `private, max-age=60` |
| `POST` | `/api/vault/track-dive` | Calculates deep-dive data for a track | `private, max-age=60` |
| `POST` | `/api/vault/album-dive` | Calculates deep-dive data for an album | `private, max-age=60` |
| `POST` | `/api/vault/enrich` | Batch-enriches up to 50 tracks via server token | `public, max-age=86400` |
| `GET` | `/api/vault/health` | Edge and local database healthcheck | `no-cache` |
| `POST` | `/api/vault/backup` | Uploads raw streaming history ZIP to Cloudflare R2 | `private, no-cache` |

### Live Spotify Proxy Endpoints (`/api/spotify/*`)
| Method | Endpoint | Description | Cache Directive |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/spotify/me` | Current Spotify user profile | `private, max-age=120` |
| `GET` | `/api/spotify/player` | Current live playback state | `private, no-cache` |
| `POST` | `/api/spotify/player` | Execute playback controls (`play`, `pause`, `next`, `previous`) | `no-cache` |
| `GET` | `/api/spotify/top-artists` | Top 50 artists by time range (`short_term`, `medium_term`, `long_term`) | `private, max-age=60` |
| `GET` | `/api/spotify/top-tracks` | Top 50 tracks by time range | `private, max-age=60` |
| `GET` | `/api/spotify/recently-played`| Last 50 played tracks | `private, max-age=30` |
| `GET` | `/api/spotify/playlists` | User's saved playlists | `private, max-age=120` |
| `GET` | `/api/spotify/artist-image` | High-speed cached artist photo proxy | `public, max-age=86400` |
| `GET` | `/api/spotify/track-preview`| High-speed cached track preview URL & cover proxy | `public, max-age=86400` |

---

## License

MIT License (c) 2025. Built with precision for music lovers and data enthusiasts.
