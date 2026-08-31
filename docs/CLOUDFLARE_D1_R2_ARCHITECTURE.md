# Cloudflare D1 (SQL) + Cloudflare R2 (Blob) + Workers Architecture

Dokumentasi arsitektur cloud-native untuk **Spotify Lifetime Vault & Analytics Dashboard** menggunakan ekosistem **Cloudflare Workers**, **Cloudflare D1 (Serverless SQLite)**, **Cloudflare R2 (Zero-Egress Object Storage)**, dan **OpenNext (`@opennextjs/cloudflare`)**.

---

## 🏛️ 1. Gambaran Arsitektur

Arsitektur ini menghubungkan aplikasi frontend Next.js 16 fullstack monolith dengan backend edge serverless:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND: Next.js 16 (App Router)                 │
│   - UI / Visualisasi Recharts & SVG (Gruvbox Flat Glass Theme)              │
│   - Client Cache: IndexedDB (`spotify-vault-db`) & localStorage             │
│   - 9 Server-Side ML Models (K-Means, Markov, Skip Classifier, MBTI, dll)   │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │ 1. Direct Backup Upload       │ 4. SQL Aggregation
                       │    (my_spotify_data.zip)      │    Response (<15ms)
                       ▼                               │
┌──────────────────────────────────────────────────────┴──────────────────────┐
│                  CLOUDFLARE WORKER (`worker/src/index.ts`)                  │
│   - REST API Router & D1-REST Gateway (/query, /rest/:table)                │
│   - Token Security & Auth Proxy (X-Secret-Key / X-D1-Secret)                │
│   - Batch Data Ingestion Router (400-query chunked execution)               │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │                               │
            ┌──────────┴──────────┐         ┌──────────┴──────────┐
            ▼                     ▼         ▼                     ▼
┌───────────────────────┐ ┌───────────────────────────────────────────┐
│     Cloudflare R2     │ │               Cloudflare D1               │
│   (Object Storage)    │ │            (Serverless SQLite)            │
├───────────────────────┤ ├───────────────────────────────────────────┤
│ • /backups/${userId}/ │ │ • artists (global catalog + lifetime ms)  │
│ • /models/${userId}/  │ │ • albums (parent artist cascade)          │
│ • /images/album-art   │ │ • tracks (audio features & Spotify IDs)   │
│ • /exports/*.json     │ │ • plays (124k stream logs + covering idx) │
└───────────────────────┘ └───────────────────────────────────────────┘
```

---

## 📁 2. Struktur Folder & Modul Terkait

```
spotify-dashboard/
├── worker/
│   ├── src/
│   │   ├── index.ts         # Gateway Worker (SQL /query, /rest/:table CRUD, Stats)
│   │   └── rest.ts          # REST Handlers (GET, POST, PUT, DELETE)
│   ├── schema.sql           # Skema SQLite D1 lengkap dengan covering indexes
│   ├── wrangler.toml        # Binding D1 & R2 configuration
│   └── package.json         # Script dev & deploy lokal
├── scripts/
│   └── apply-d1-schema.mjs  # Automated schema migration & index optimizer
├── src/
│   ├── app/api/
│   │   ├── vault/           # Next.js Serverless Vault REST Endpoints
│   │   ├── spotify/         # Spotify Proxy & Telemetry Endpoints
│   │   └── d1/query/        # Next.js Direct D1 Proxy Route
│   ├── server/              # 100% Server-side Services, ML Models & Cache
│   │   ├── ml/              # 9 Machine Learning Services
│   │   ├── services/        # Analytics, Preprocessing, Deep Dive, Vault
│   │   └── rest/response.ts # Standardized RestResponse Envelope
│   └── lib/
│       ├── d1-client.ts     # Client adapter Next.js -> D1 REST Gateway
│       ├── rest-d1.ts       # Table REST client wrapper
│       └── vault-db.ts      # IndexedDB lokal (fallback offline)
└── docs/
    └── CLOUDFLARE_D1_R2_ARCHITECTURE.md # Dokumen ini
```

---

## 🗄️ 3. Skema Relasional Database D1 (`worker/schema.sql`)

Database D1 mengaktifkan integritas referensial penuh dengan `PRAGMA foreign_keys = ON`:

```sql
PRAGMA foreign_keys = ON;

-- 1. Master Table: ARTISTS
CREATE TABLE IF NOT EXISTS artists (
    name TEXT PRIMARY KEY,
    id TEXT,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    genres TEXT,
    image_url TEXT,
    spotify_uri TEXT,
    followers INTEGER DEFAULT 0,
    popularity INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_artists_id ON artists(id);
CREATE INDEX IF NOT EXISTS idx_artists_spotify_uri ON artists(spotify_uri);
CREATE INDEX IF NOT EXISTS idx_artists_plays ON artists(total_plays);
CREATE INDEX IF NOT EXISTS idx_artists_ms ON artists(total_ms_played);

-- 2. Master Table: ALBUMS
CREATE TABLE IF NOT EXISTS albums (
    id TEXT PRIMARY KEY,
    spotify_id TEXT,
    spotify_uri TEXT,
    name TEXT NOT NULL,
    artist TEXT NOT NULL REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE,
    total_ms_played INTEGER DEFAULT 0,
    total_plays INTEGER DEFAULT 0,
    image_url TEXT,
    release_date TEXT
);
CREATE INDEX IF NOT EXISTS idx_albums_spotify_id ON albums(spotify_id);
CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist);

-- 3. Master Table: TRACKS
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    spotify_id TEXT,
    spotify_uri TEXT,
    name TEXT NOT NULL,
    artist TEXT NOT NULL REFERENCES artists(name) ON UPDATE CASCADE ON DELETE CASCADE,
    album_id TEXT REFERENCES albums(id) ON UPDATE CASCADE ON DELETE SET NULL,
    album_name TEXT,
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
    last_enriched_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tracks_spotify_id ON tracks(spotify_id);
CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
CREATE INDEX IF NOT EXISTS idx_tracks_album_id ON tracks(album_id);
CREATE INDEX IF NOT EXISTS idx_tracks_enrichment ON tracks(needs_enrichment);

-- 4. User Playback History Table: PLAYS
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL DEFAULT 'default_user',
    track_uri TEXT NOT NULL REFERENCES tracks(id) ON UPDATE CASCADE ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER GENERATED ALWAYS AS (CASE WHEN ms_played < 30000 OR reason_end = 'fwdbtn' THEN 1 ELSE 0 END) STORED,
    UNIQUE(user_id, track_uri, timestamp)
);
CREATE INDEX IF NOT EXISTS idx_plays_user_timestamp ON plays(user_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_user_track ON plays(user_id, track_uri);
CREATE INDEX IF NOT EXISTS idx_plays_covering_analytics ON plays(user_id, timestamp, track_uri, ms_played);
```

---

## 🔒 4. Gateway REST, Dedicated Chart APIs & Caching Tier

### 4.1 4-Tier Cache-First Architecture
Sistem menerapkan hierarki caching 4 lapis berurutan (*Cache First -> D1 Fallback*):
1. **L1: Hot Isolate In-Memory Cache (`< 0.05ms`):** Map lookup sinkron di dalam V8 isolate memori untuk meredam pemanggilan ulang komponen.
2. **L2: Cloudflare Edge CDN Cache (`< 2ms`):** `EdgeCache.match()` mengecek Cache Storage API global Cloudflare (`caches.default`) berdasarkan URL request.
3. **L3: `VaultServerCache` In-Memory Plays Tier (`< 0.1ms`):** Memory cache riwayat streaming user dengan *single-flight deduplication* (`inFlightCacheFetches`).
4. **L4: Cloudflare D1 Batched Queued Fallback:** Dieksekusi hanya saat seluruh cache miss, dalam chunk 10.000 row dengan *cooperative queue yielding* (`yieldToQueue()`) agar CPU time tetap < 5ms.

### 4.2 Dedicated REST API per Visualisasi & Data List
Setiap visualisasi analitik dan list data memiliki endpoint dedicated terpisah:
* `GET /api/vault/stats`: Agregat KPI overview instan (`totalPlays`, `totalMsPlayed`, `minDate`, `maxDate`).
* `GET /api/vault/top-artists`: Dedicated endpoint ranking Top Artists (support sorting `ms` / `plays`).
* `GET /api/vault/top-tracks`: Dedicated endpoint ranking Top Tracks (support sorting `ms` / `plays`).
* `GET /api/vault/analytics/velocity`: Dataset Monthly Velocity Barometer.
* `GET /api/vault/analytics/calendar`: Dataset Calendar Streak Heatmap.
* `GET /api/vault/analytics/duration`: Dataset Track Duration Spectrum.
* `GET /api/vault/analytics/sessions`: Dataset Listening Session Analyzer.
* `GET /api/vault/analytics/discovery`: Dataset Discovery vs Comfort Zone.
* `GET /api/vault/analytics/golden-hour`: Dataset Circular Golden Hour 24h radar polygon.
* `GET /api/vault/analytics/behavior`: Dataset Listening Behavior Breakdown.
* `GET /api/vault/analytics/albums`: Dataset Top Albums Gallery.
* `GET /api/vault/analytics/genres`: Dataset Top Genres Spectrum.

### 4.3 Sequential Staggered (Runtut) Queue Execution
Pada antarmuka Vault (`src/app/vault/page.tsx`), data dimuat secara berurutan (*staggered queue*) dengan micro-yield delay (100ms - 120ms) antar tahap:
`Step 1 (Summary Stats)` ➔ `Step 2 (Top Artists)` ➔ `Step 3 (Top Tracks)` ➔ `Step 4 (Progressive Charts Stage 1-6)`.

### 4.4 Gateway REST & Batch Authentication
Gateway Worker (`worker/src/index.ts`) menyediakan akses terproteksi untuk eksekusi query raw dan batch:
* **Headers:** `X-Secret-Key`, `X-D1-Secret`, atau `Authorization: Bearer <SECRET>`
* **Endpoints:**
  - `POST /query` & `POST /api/query`: Menerima payload `{ query: string, params?: any[] }` atau `{ batch: Array<{ query: string, params?: any[] }> }`.
  - `GET, POST, PUT, DELETE /rest/:table` & `/rest/:table/:id`: Operasi RESTful CRUD dinamis langsung ke tabel database D1.

---

## 💻 5. Menjalankan di Lingkungan Lokal (Local Development)

Wrangler menyediakan emulator SQLite D1 dan R2 lokal secara otomatis.

### Langkah 1: Inisialisasi database lokal
```bash
pnpm run init:d1
```

### Langkah 2: Jalankan Next.js & Cloudflare Worker bersamaan
```bash
pnpm run dev
```
- Next.js: `http://127.0.0.1:3000`
- Cloudflare Miniflare Worker: `http://127.0.0.1:8787`

---

## 🌐 6. Deployment ke Cloudflare Edge (Production)

Deployment dilakukan secara otomatis melalui GitHub Actions (`.github/workflows/deploy.yml`) saat commit di-push ke branch `main`:
1. `pnpm exec tsc --noEmit`
2. Auto-discovery Cloudflare D1 Database ID
3. `node scripts/apply-d1-schema.mjs`
4. Runtime variable injection ke `wrangler.toml [vars]`
5. `pnpm opennextjs-cloudflare build`
6. `wrangler deploy` via `cloudflare/wrangler-action@v3`

---

## 📊 7. Keunggulan Arsitektur D1 + R2 + OpenNext

1. **Covering Indexes:** Menghasilkan query agregasi analitik nol table-scan (< 15ms).
2. **Sinkronisasi Multi-Perangkat:** Buka dashboard dari perangkat mana pun tanpa upload ulang arsip ZIP.
3. **Hybrid Resilience:** Jika koneksi internet terputus atau mode offline aktif, aplikasi otomatis fallback ke `IndexedDB` browser lokal.
4. **Zero-Egress Cost:** Penyimpanan R2 dan komputasi D1 gratis dalam batas Cloudflare Free Tier.
