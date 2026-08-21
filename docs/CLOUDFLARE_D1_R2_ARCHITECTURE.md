# Cloudflare D1 (SQL) + Cloudflare R2 (Blob) + Workers Architecture

Dokumentasi arsitektur cloud-native untuk **Spotify Lifetime Vault & Analytics Dashboard** menggunakan ekosistem **Cloudflare Workers**, **Cloudflare D1 (Serverless SQLite)**, dan **Cloudflare R2 (Zero-Egress Object Storage)**.

---

## 🏛️ 1. Gambaran Arsitektur

Arsitektur ini menghubungkan aplikasi frontend Next.js dengan backend edge serverless:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND: Next.js (App Router)                    │
│   - UI / Visualisasi Recharts (Gruvbox Theme)                               │
│   - Offline Cache: IndexedDB (`spotify-vault-db`)                           │
│   - Client ML: TensorFlow.js & Markov Next-Track                            │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │ 1. Direct Backup Upload       │ 4. SQL Aggregation
                       │    (my_spotify_data.zip)      │    Response (<15ms)
                       ▼                               │
┌──────────────────────────────────────────────────────┴──────────────────────┐
│                  CLOUDFLARE WORKER (`worker/src/index.ts`)                  │
│   - REST API Router (CORS Enabled)                                          │
│   - Token Security & Auth Proxy                                             │
│   - Batch Data Ingestion Router                                             │
└──────────────────────┬───────────────────────────────▲──────────────────────┘
                       │                               │
            ┌──────────┴──────────┐         ┌──────────┴──────────┐
            ▼                     ▼         ▼                     ▼
┌───────────────────────┐ ┌───────────────────────────────────────────┐
│     Cloudflare R2     │ │               Cloudflare D1               │
│   (Object Storage)    │ │            (Serverless SQLite)            │
├───────────────────────┤ ├───────────────────────────────────────────┤
│ • /backups/*.zip      │ │ • tracks (id, name, artist, bpm, energy)  │
│ • /models/*.bin       │ │ • plays (124k stream logs + indexes)      │
│ • /images/album-art   │ │ • artists (lifetime totals)               │
│ • /exports/*.json.gz  │ │ • albums (aggregated releases)            │
└───────────────────────┘ └───────────────────────────────────────────┘
```

---

## 📁 2. Struktur Folder & Kode

```
spotify-dashboard/
├── worker/
│   ├── src/
│   │   └── index.ts         # Endpoint Worker (Stats, Deep Dive, Ingest, R2 Backup)
│   ├── schema.sql           # Skema SQLite D1 lengkap dengan index
│   ├── wrangler.toml        # Binding D1 & R2 configuration
│   └── package.json         # Script dev & deploy lokal
├── src/
│   └── lib/
│       ├── cloud-vault.ts   # Client adapter Next.js -> Cloudflare API
│       └── vault-db.ts      # IndexedDB lokal (fallback offline)
└── docs/
    └── CLOUDFLARE_D1_R2_ARCHITECTURE.md # Dokumen ini
```

---

## 🗄️ 3. Skema Database D1 (`worker/schema.sql`)

### Table: `tracks`
Master katalog lagu unik (menghindari duplikasi metadata).
```sql
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,                 -- Spotify URI atau local:artist:name
    name TEXT NOT NULL,
    artist TEXT NOT NULL,
    album_name TEXT,
    album_image_url TEXT,
    audio_preview_url TEXT,
    genres TEXT,                         -- JSON array string
    danceability REAL,
    energy REAL,
    valence REAL,
    tempo REAL,
    acousticness REAL,
    needs_enrichment INTEGER DEFAULT 1,
    last_enriched_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
```

### Table: `plays`
Menyimpan 124.677+ log pemutaran dengan indexed timestamp untuk query rentang tanggal ultra-cepat.
```sql
CREATE TABLE IF NOT EXISTS plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_uri TEXT NOT NULL,
    timestamp INTEGER NOT NULL,          -- Unix ms
    ms_played INTEGER NOT NULL,
    reason_start TEXT,
    reason_end TEXT,
    platform TEXT,
    is_skip INTEGER GENERATED ALWAYS AS (CASE WHEN ms_played < 30000 OR reason_end = 'fwdbtn' THEN 1 ELSE 0 END) STORED,
    FOREIGN KEY (track_uri) REFERENCES tracks(id)
);
CREATE INDEX IF NOT EXISTS idx_plays_timestamp ON plays(timestamp);
CREATE INDEX IF NOT EXISTS idx_plays_track_uri ON plays(track_uri);
```

---

## 💻 4. Menjalankan di Lingkungan Lokal (Local Development)

Wrangler menyediakan emulator SQLite D1 dan R2 lokal secara otomatis tanpa memerlukan akun berbayar atau koneksi internet.

### Langkah 1: Masuk ke folder `worker` dan inisialisasi database lokal
```bash
cd worker

# Install dependencies (wrangler)
pnpm install

# Eksekusi schema SQL ke emulator D1 lokal
npx wrangler d1 execute spotify-vault-db --local --file=./schema.sql
```

### Langkah 2: Jalankan Cloudflare Worker di Localhost
```bash
npx wrangler dev
```
Worker akan berjalan di `http://127.0.0.1:8787` dengan emulasi D1 dan R2 lokal.

### Langkah 3: Konfigurasi Frontend Next.js
Tambahkan environment variable pada `.env.local`:
```env
NEXT_PUBLIC_CLOUDFLARE_WORKER_URL=http://127.0.0.1:8787
```

---

## 🌐 5. Deployment ke Cloudflare Cloud (Production)

Saat siap deploy ke edge global:

```bash
# 1. Login ke akun Cloudflare
npx wrangler login

# 2. Buat D1 Database di Cloudflare Cloud
npx wrangler d1 create spotify-vault-db
# (Salin 'database_id' yang dihasilkan ke worker/wrangler.toml)

# 3. Buat R2 Bucket
npx wrangler r2 bucket create spotify-vault-storage

# 4. Terapkan schema SQL ke remote D1
npx wrangler d1 execute spotify-vault-db --remote --file=./schema.sql

# 5. Deploy Worker ke Global Edge
npx wrangler deploy
```

---

## 📊 6. Keunggulan Arsitektur D1 + R2

1. **Sinkronisasi Multi-Perangkat:** Buka dashboard dari iPhone, Android, atau laptop lain tanpa upload ulang ZIP.
2. **Kecepatan Edge (< 15ms):** Cloudflare D1 menjalankan SQLite langsung di data center terdekat dengan pengguna.
3. **Biaya $0 (Free Tier):**
   * D1 Free Tier: **5 GB Storage & 5 Juta Query/hari** (Database 10 tahun Anda hanya ~20 MB).
   * R2 Free Tier: **10 GB Storage & Zero Egress Fee**.
4. **Hybrid Resilience:** Jika koneksi internet terputus, aplikasi otomatis fallback ke `IndexedDB` browser lokal.
