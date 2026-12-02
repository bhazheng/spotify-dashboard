# Cloudflare D1 (SQL) + Cloudflare R2 (Blob) + Service Binding Architecture

Dokumentasi arsitektur cloud-native untuk **Spotify Dashboard & Lifetime Audio Vault OS** menggunakan **SvelteKit 2 + Svelte 5 (`frontend-svelte/`)**, **Rust Cloudflare Worker (`backend-rs/`, `workers-rs` 0.5)**, **Cloudflare Service Bindings (`BACKEND`)**, **Cloudflare D1 (Serverless SQLite)**, dan **Cloudflare R2 (Zero-Egress Object Storage)**.

---

## 1. Gambaran Arsitektur

Arsitektur ini memisahkan lapisan presentasi edge dan lapisan komputasi/data melalui **Cloudflare Service Binding** internal (zero public internet hop, latensi sub-milidetik):

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│               FRONTEND: SvelteKit 2 + Svelte 5 (`frontend-svelte/`)         │
│   - Gruvbox Flat Glass OS (Tailwind CSS v4 + lucide-svelte + SVG Charts)    │
│   - Client Cache: sessionStorage (`sv_chart_v1_`), localStorage, IndexedDB  │
│   - Server Hook Proxy (`src/hooks.server.ts`): `/api/*` -> `BACKEND`        │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │ Cloudflare Service Binding    │ JSON / 302 Redirect
                       │ (`BACKEND` -> `spotify-vault-worker`)
                       ▼                               │
┌──────────────────────────────────────────────────────┴──────────────────────┐
│            BACKEND WORKER: Rust `workers-rs` 0.5 (`backend-rs/`)            │
│   - Router (`src/lib.rs`) & Auth `sv_session` HMAC-SHA256 JWT (`src/auth.rs`)│
│   - Pure-Rust Analytics & 9 ML Models (`crates/compute/`)                   │
│   - D1 SQL Pushdown + 10k-row Batched Loader + D1-REST Gateway              │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │                               │
            ┌──────────┴──────────┐         ┌──────────┴──────────┐
            ▼                     ▼         ▼                     ▼
┌───────────────────────┐ ┌───────────────────────────────────────────┐
│     Cloudflare R2     │ │               Cloudflare D1               │
│   (`BUCKET` binding)  │ │              (`DB` binding)               │
├───────────────────────┤ ├───────────────────────────────────────────┤
│ • backups/${userId}/  │ │ • artists (global catalog)                │
│ • models/${userId}/   │ │ • albums (FK -> artists.name)             │
│   (9 ML JSON caches)  │ │ • tracks (FK -> artists, albums)          │
│                       │ │ • plays (user_id + covering index)        │
└───────────────────────┘ └───────────────────────────────────────────┘
```

---

## 2. Struktur Folder & Modul Terkait

```text
spotify-dashboard/
├── frontend-svelte/
│   ├── src/
│   │   ├── hooks.server.ts        # Proxy `/api/*` ke `env.BACKEND` (prod) atau `:8787` (dev)
│   │   ├── app.css                # Token tema Gruvbox Flat Glass OS & Tailwind v4
│   │   ├── routes/
│   │   │   ├── +page.svelte       # Live Spotify Telemetry Dashboard (`/`)
│   │   │   └── vault/+page.svelte # Lifetime Audio Vault OS & Behavioral AI Hub (`/vault`)
│   │   └── lib/
│   │       ├── api/client.ts      # `authApi`, `spotifyApi`, `vaultApi`, `runStaggeredQueue`
│   │       ├── stores/            # `auth.svelte.ts`, `audio.svelte.ts`
│   │       ├── utils/             # `vault-preprocess.ts` (JSZip client preprocessing)
│   │       └── components/        # `live/`, `vault/`, `vault-stats/`, `ml/`, `shell/`, `ui/`
│   ├── svelte.config.js           # `@sveltejs/adapter-cloudflare`
│   ├── wrangler.toml              # Binding `ASSETS` + Service Binding `BACKEND`
│   └── package.json
├── backend-rs/
│   ├── Cargo.toml                 # Workspace: `spotify-vault-worker` + `crates/compute`
│   ├── build-worker.mjs           # Build `wasm32-unknown-unknown` + `wasm-bindgen` + `shim.mjs`
│   ├── wrangler.toml              # Worker `spotify-vault-worker` (D1 `DB` & R2 `BUCKET`)
│   ├── schema.sql                 # Skema SQLite D1 lengkap dengan covering index
│   ├── crates/compute/            # Crate Rust murni `spotify-vault-compute`
│   │   └── src/
│   │       ├── analytics.rs       # 9 agregator analitik Vault
│   │       └── ml/                # 9 model ML (kmeans, markov, skip, taste, dll.)
│   └── src/
│       ├── lib.rs                 # Entrypoint `#[event(fetch)]` & registrasi route
│       ├── auth.rs                # Spotify OAuth + `sv_session` HMAC-SHA256 JWT (24h strict)
│       ├── cache.rs               # Cloudflare Edge Cache (`Cache::default()`) & helper R2
│       ├── compute_bridge.rs      # Adapter `PlayLog` -> `spotify-vault-compute`
│       ├── d1_utils.rs            # `build_multi_row_insert` (<= 90 vars), `d1_batch_execute`
│       └── routes/
│           ├── vault.rs           # Endpoint `/api/vault/*` + SQL pushdown + 10k batching
│           ├── spotify.rs         # Proxy & telemetri `/api/spotify/*`
│           └── d1.rs              # Gateway `/api/query`, `/api/d1/query`, `/rest/:table`
└── docs/
    ├── CLOUDFLARE_D1_R2_ARCHITECTURE.md
    └── DEPLOY_CLOUDFLARE_GUIDE.md
```

---

## 3. Skema Relasional Database D1 (`backend-rs/schema.sql`)

Database D1 mengaktifkan integritas referensial penuh dengan `PRAGMA foreign_keys = ON`:

```sql
PRAGMA foreign_keys = ON;

-- 1. Global Shared Catalog: Artists (Parent Entity)
CREATE TABLE IF NOT EXISTS artists (
    id TEXT,
    name TEXT PRIMARY KEY COLLATE NOCASE,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    spotify_uri TEXT,
    followers INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0,
    needs_enrichment INTEGER DEFAULT 1
);

-- 2. Global Shared Catalog: Albums (Child of Artists)
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    spotify_id TEXT,
    spotify_uri TEXT,
    name TEXT NOT NULL COLLATE NOCASE,
    artist TEXT NOT NULL COLLATE NOCASE,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT,
    FOREIGN KEY (artist) REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist COLLATE NOCASE);

-- 3. Global Shared Catalog: Tracks (Child of Artists and Albums)
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    spotify_id TEXT,
    spotify_uri TEXT,
    name TEXT NOT NULL COLLATE NOCASE,
    artist TEXT NOT NULL COLLATE NOCASE,
    album_id TEXT,
    album_name TEXT COLLATE NOCASE,
    album_image_url TEXT,
    audio_preview_url TEXT,
    genres TEXT,
    danceability REAL,
    energy REAL,
    valence REAL,
    tempo REAL,
    acousticness REAL,
    duration_ms INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0,
    needs_enrichment INTEGER DEFAULT 1,
    last_enriched_at INTEGER,
    FOREIGN KEY (artist) REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (album_id) REFERENCES albums(id) ON UPDATE CASCADE ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist COLLATE NOCASE);

-- 4. User-Scoped Isolated Table: Plays (Child of Tracks)
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    track_uri TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER DEFAULT 0,
    FOREIGN KEY (track_uri) REFERENCES tracks(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_plays_unique_event ON plays(user_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_user_timestamp_ms ON plays(user_id, timestamp, ms_played);

PRAGMA optimize;
```

---

## 4. Proxy Service Binding, Autentikasi `sv_session` & Caching 4-Tier

### 4.1 SvelteKit Server Proxy (`frontend-svelte/src/hooks.server.ts`)
Semua request browser ke `/api/*` ditangani oleh hook server SvelteKit:
- Meneruskan header `X-Forwarded-Host` dan `X-Forwarded-Proto` agar callback OAuth tetap memakai origin browser (`http://127.0.0.1:3000` saat dev lokal, atau domain `workers.dev` di produksi).
- Menggunakan `redirect: 'manual'` dan `getSetCookie()` agar respon `302` dan seluruh cookie (`sv_session`, `sv_oauth_state`) diteruskan langsung ke browser.
- Pada runtime Cloudflare, request dikirim via `event.platform?.env?.BACKEND.fetch(...)` (**Service Binding** ke `spotify-vault-worker`). Pada pengembangan lokal, request diteruskan ke `http://127.0.0.1:8787`.

### 4.2 Autentikasi `sv_session` (`backend-rs/src/auth.rs`)
- Cookie sesi `sv_session` berisi JWT bertanda tangan HMAC-SHA256 (`HS256`) dengan `HttpOnly; SameSite=Lax; Path=/; Max-Age=86400` (`; Secure` saat HTTPS).
- Kedaluwarsa **ketat 24 jam** (`SESSION_MAX_AGE_SEC = 86_400`, divalidasi terhadap `created_at + 86_400_000`, `session_expires_at`, dan `exp`). Token kedaluwarsa atau tidak valid langsung ditolak (`SessionExpiredError` / `InvalidSessionError`) dan cookie dihapus (`Max-Age=0`).
- Access token & refresh token Spotify tersimpan di dalam JWT `sv_session` dan di-refresh otomatis bila tersisa <= 30 detik sebelum expired.

### 4.3 Hierarki Caching 4-Tier
1. **L1 — Hot Isolate Memory:** `thread_local!` `ISOLATE_PLAYS_CACHE` (TTL 15 menit) dan `RESOLVED_USER_CACHE` di dalam isolate WebAssembly Rust Worker.
2. **L2 — Cloudflare Edge CDN Cache:** `Cache::default()` (`edge_cache_match` / `edge_cache_put`) dengan canonical cache key yang mengisolasi user via parameter `__uid`.
3. **L3 — Cloudflare R2 Read-Through (`BUCKET`):** Menyimpan hasil model ML (`models/${userId}/${model}.json`) serta arsip backup ZIP (`backups/${userId}/`).
4. **L4 — Cloudflare D1 SQL Pushdown & Batched Fallback (`DB`):** Agregasi SQL langsung (`velocity`, `golden-hour`, `behavior`, `duration`, `albums`, `calendar`, `genres`, `discovery`, `sessions`) memanfaatkan `idx_plays_user_timestamp_ms`, atau pemuatan bertahap `load_plays_batched` per 10.000 baris dengan cooperative yielding (`Delay::from(Duration::from_millis(0)).await`).

### 4.4 Dedicated REST API per Chart & 3-Way Staggered Waves
Setiap metrik Vault memiliki endpoint terpisah:
- `GET /api/vault/stats` — KPI total (`totalPlays`, `totalMsPlayed`, `firstPlayDate`, `lastPlayDate`)
- `GET /api/vault/top-artists` & `GET /api/vault/top-tracks` — Ranking teratas (`sortBy=ms|plays`)
- `GET /api/vault/analytics/:chart` — Endpoint per chart: `albums`, `genres`, `velocity`, `calendar`, `discovery`, `duration`, `sessions`, `golden-hour`, `behavior`
- `GET /api/vault/ml?model=...` — 9 model ML murni Rust (`personality`, `capsule`, `anomaly`, `obsession`, `markov`, `skip`, `migration`, `kmeans`, `taste`)

Pada UI (`VaultDashboard.svelte` & `ProgressiveVaultAnalytics.svelte`), pemuatan mengikuti waterfall berurutan dengan `untrack()` dan `AbortController`:
1. Stage 1: Summary KPI (`/api/vault/stats`)
2. Stage 2 (jeda 40ms): Top Artists + Top Tracks paralel
3. Stage 3 (jeda 40ms): Hydrate cache `sessionStorage` (`sv_chart_v1_`, TTL 10 menit), lalu eksekusi chart yang belum ter-cache dalam **gelombang 3 request paralel** (`WAVE_SIZE = 3`) dengan micro-delay antar gelombang.

### 4.5 Gateway SQL & REST D1 (`backend-rs/src/routes/d1.rs`)
Endpoint kontrol terproteksi oleh `X-Secret-Key`, `X-D1-Secret`, atau `Authorization: Bearer` (dicocokkan dengan `D1_REST_SECRET` / `AUTH_SECRET`):
- `POST /api/query`, `POST /api/d1/query`, `POST /query` — Eksekusi SQL tunggal atau batch (maksimal 400 statement per chunk).
- `GET, POST, PUT, PATCH, DELETE /api/rest/:table` & `/rest/:table/:id` — Operasi CRUD dinamis ke tabel D1.

---

## 5. Build Pipeline Rust WASM & Pengembangan Lokal

`backend-rs/build-worker.mjs` menjalankan pipeline kompilasi Worker secara otomatis saat `wrangler dev` maupun `wrangler deploy`:
1. Menjalankan `cargo build --target wasm32-unknown-unknown --release` (atau `--dev`). Di Windows, jika toolchain `stable-x86_64-pc-windows-gnu` tersedia, script otomatis memilihnya.
2. Menjalankan `wasm-bindgen --no-typescript --target bundler --out-dir build/worker --out-name index` dan menyalin `index_bg.wasm` ke `index.wasm`.
3. Menghasilkan `build/worker/shim.mjs` yang mengekspor `Entrypoint extends WorkerEntrypoint` (`fetch`, `queue`, `scheduled`) sesuai standar `worker` crate 0.5.

### Menjalankan Secara Lokal
```bash
# 1. Inisialisasi skema D1 lokal
cd backend-rs
npx wrangler d1 execute spotify-vault-db --local --file=schema.sql

# 2. Jalankan Rust Worker di :8787
npx wrangler dev --port 8787

# 3. Di terminal lain, jalankan SvelteKit dev server di :3000
cd ../frontend-svelte
pnpm install
pnpm dev
```

---

## 6. Keunggulan Arsitektur Rust Worker + Svelte 5

1. **Eksekusi Komputasi & ML di WebAssembly:** Semua 9 model ML dan agregasi ratusan ribu log berjalan di Rust (`spotify-vault-compute`) tanpa overhead garbage collector JS.
2. **Service Binding Tanpa Overhead Jaringan:** SvelteKit berkomunikasi dengan `spotify-vault-worker` secara langsung di dalam jaringan edge Cloudflare melalui binding `BACKEND`.
3. **Covering Indexes D1:** Agregasi analitik berjalan langsung di SQLite tanpa full table-scan.
4. **Ketahanan Hybrid Offline:** Cache multi-layer di browser (`sessionStorage`, `localStorage`, `IndexedDB`) menjaga dashboard tetap responsif saat offline atau terkena limit API.
