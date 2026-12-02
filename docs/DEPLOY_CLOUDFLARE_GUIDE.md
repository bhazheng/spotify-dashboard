# Panduan Lengkap Deploy Cloudflare Workers (Rust Worker + SvelteKit), D1 & R2

Panduan ini menjelaskan langkah persiapan resource Cloudflare, konfigurasi secret, pengujian lokal, hingga deployment produksi untuk arsitektur dua-Worker terhubung via **Cloudflare Service Binding**:
1. **Backend Worker (`backend-rs/`):** `spotify-vault-worker` (Rust `workers-rs` 0.5 + `wasm-bindgen`, terhubung ke D1 `DB` dan R2 `BUCKET`).
2. **Frontend Worker (`frontend-svelte/`):** `spotify-dashboard-svelte` (SvelteKit 2 + Svelte 5 via `@sveltejs/adapter-cloudflare`, terhubung ke backend via Service Binding `BACKEND`).

> **Urutan Deploy Penting:** Selalu deploy **`backend-rs/`** terlebih dahulu sebelum **`frontend-svelte/`**, karena `frontend-svelte/wrangler.toml` mendeklarasikan Service Binding `[[services]] binding = "BACKEND" service = "spotify-vault-worker"` yang harus sudah eksis di akun Cloudflare Anda.

---

## 1. Prasyarat Tooling

Pastikan perangkat lokal atau runner CI memiliki:
- **Node.js** `v20.x` atau `v22.x` LTS & **pnpm** (`v10+` / `v11`)
- **Rust Toolchain** (`rustup`) dengan target `wasm32-unknown-unknown`:
  ```bash
  rustup target add wasm32-unknown-unknown
  ```
- **`wasm-bindgen-cli`** (versi kompatibel dengan `wasm-bindgen = "0.2"` di `backend-rs/Cargo.lock`, misal via `cargo install wasm-bindgen-cli`):
  ```bash
  wasm-bindgen --version
  ```
- **Wrangler CLI** (`npx wrangler --version`) yang sudah terautentikasi:
  ```bash
  npx wrangler login
  ```

---

## 2. Persiapan Resource di Cloudflare Dashboard

### 2.1 Buat Database D1 (`spotify-vault-db`)
1. Buka [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Storage & Databases** -> **D1 SQL Database**.
2. Klik **Create database** dan beri nama `spotify-vault-db`.
3. Catat **Database ID** (UUID) yang dihasilkan, lalu perbarui `database_id` pada `backend-rs/wrangler.toml`:
   ```toml
   [[d1_databases]]
   binding = "DB"
   database_name = "spotify-vault-db"
   database_id = "<UUID-D1-ANDA>"
   ```
4. Terapkan skema tabel dan covering index ke database D1 remote:
   ```bash
   cd backend-rs
   npx wrangler d1 execute spotify-vault-db --remote --file=schema.sql
   ```

### 2.2 Buat Bucket R2 (`spotify-vault-storage`)
1. Buka **Storage & Databases** -> **R2 Object Storage**.
2. Klik **Create bucket** dengan nama `spotify-vault-storage`.
3. Pastikan konfigurasi di `backend-rs/wrangler.toml` cocok:
   ```toml
   [[r2_buckets]]
   binding = "BUCKET"
   bucket_name = "spotify-vault-storage"
   ```

---

## 3. Konfigurasi Secrets (Lokal & Produksi)

### 3.1 Pengembangan Lokal (`backend-rs/.dev.vars`)
Buat berkas `backend-rs/.dev.vars` (sudah di-ignore oleh `backend-rs/.gitignore`):
```env
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
AUTH_SECRET=your_32_character_random_string
D1_REST_SECRET=your_d1_admin_secret
AUTH_URL=http://127.0.0.1:3000
```
Pada [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), daftarkan Redirect URI lokal:
```text
http://127.0.0.1:3000/api/auth/callback/spotify
```

### 3.2 Produksi Cloudflare Worker (`wrangler secret put`)
Set seluruh secret langsung ke Worker `spotify-vault-worker` di `backend-rs/`:
```bash
cd backend-rs
npx wrangler secret put SPOTIFY_CLIENT_ID
npx wrangler secret put SPOTIFY_CLIENT_SECRET
npx wrangler secret put AUTH_SECRET
npx wrangler secret put D1_REST_SECRET
```
*(Opsional)* Jika ingin mengunci Redirect URI produksi secara eksplisit:
```bash
npx wrangler secret put SPOTIFY_REDIRECT_URI
# Contoh nilai: https://spotify-dashboard-svelte.<subdomain>.workers.dev/api/auth/callback/spotify
```
Pastikan Redirect URI produksi tersebut juga didaftarkan di Spotify Developer Dashboard. Tanpa `SPOTIFY_REDIRECT_URI`, `backend-rs/src/auth.rs` otomatis membaca header `X-Forwarded-Host` dan `X-Forwarded-Proto` yang dikirim oleh `frontend-svelte/src/hooks.server.ts`.

---

## 4. Verifikasi & Pengembangan Lokal

### 4.1 Inisialisasi D1 Lokal & Jalankan Kedua Server
```bash
# Terminal 1: Inisialisasi D1 lokal & jalankan Rust Worker (:8787)
cd backend-rs
npx wrangler d1 execute spotify-vault-db --local --file=schema.sql
npx wrangler dev --port 8787

# Terminal 2: Jalankan SvelteKit dev server (:3000)
cd frontend-svelte
pnpm install
pnpm dev
```
Buka `http://127.0.0.1:3000` di browser. Semua request `/api/*` otomatis diteruskan oleh `frontend-svelte/src/hooks.server.ts` ke `http://127.0.0.1:8787`.

### 4.2 Verifikasi Build & Unit Tests
```bash
# Uji unit test Rust compute & auth
cd backend-rs
cargo test --workspace

# Uji typecheck & build SvelteKit
cd ../frontend-svelte
pnpm check
pnpm build
```

---

## 5. Deploy Produksi Manual via CLI

### Langkah 1: Deploy Backend Rust Worker (`backend-rs/`)
```bash
cd backend-rs
npx wrangler deploy
```
`wrangler deploy` otomatis mengeksekusi `[build] command = "node build-worker.mjs"`, mengompilasi WASM release, menjalankan `wasm-bindgen`, menghasilkan `build/worker/shim.mjs`, dan mengunggah Worker `spotify-vault-worker`.

### Langkah 2: Deploy Frontend SvelteKit (`frontend-svelte/`)
Pastikan `frontend-svelte/wrangler.toml` memiliki Service Binding yang mengarah ke nama Worker backend (`spotify-vault-worker`):
```toml
name = "spotify-dashboard-svelte"
main = ".svelte-kit/cloudflare/_worker.js"
compatibility_date = "2024-11-01"
compatibility_flags = ["nodejs_compat"]

[assets]
binding = "ASSETS"
directory = ".svelte-kit/cloudflare"

[[services]]
binding = "BACKEND"
service = "spotify-vault-worker"
```
Lalu build dan deploy:
```bash
cd frontend-svelte
pnpm install
pnpm build
npx wrangler deploy
```

---

## 6. Verifikasi Pasca-Deploy

1. Cek endpoint kesehatan melalui domain frontend (melewati Service Binding `BACKEND`):
   ```bash
   curl https://spotify-dashboard-svelte.<subdomain>.workers.dev/api/health
   ```
   Respons sukses harus mengembalikan `"framework": "Rust workers-rs"`.
2. Cek konektivitas D1 & R2 Vault:
   ```bash
   curl https://spotify-dashboard-svelte.<subdomain>.workers.dev/api/vault/health
   ```
3. Uji login Spotify OAuth dari browser pada URL frontend dan pastikan cookie `sv_session` (`HttpOnly`, `Max-Age=86400`) tersimpan dengan benar.
