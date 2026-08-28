# Panduan Lengkap Deploy Cloudflare Workers, OpenNext, D1 & R2

Panduan ini berisi 2 metode deployment untuk platform **Spotify Dashboard & Lifetime Audio Vault OS**:
1. **Metode A: Otomatis via GitHub Actions CI/CD (Recommended Fullstack OpenNext)**
2. **Metode B: Melalui Cloudflare Dashboard (GUI Web Dash)**

---

## 🛠️ 1. Persiapan Resource di Cloudflare Dashboard (dash.cloudflare.com)

Sebelum deployment pertama kali, siapkan **D1 Database** dan **R2 Bucket** di Cloudflare Dashboard:

### 1.1 Buat Database D1 di Cloudflare Dashboard
1. Buka [Cloudflare Dashboard](https://dash.cloudflare.com/) $\to$ Pilih akun Anda.
2. Di sidebar kiri, buka menu **Storage & Databases** $\to$ **D1 SQL Database**.
3. Klik tombol **Create database** $\to$ beri nama: `spotify-vault-db`.
4. Salin isi berkas `worker/schema.sql` ke tab **Console** dan klik **Execute** (atau biarkan GitHub Actions menerapkannya secara otomatis).
5. Catat **Database ID** (UUID) yang tertera di halaman D1.

### 1.2 Buat Bucket R2 di Cloudflare Dashboard
1. Di sidebar kiri, buka menu **Storage & Databases** $\to$ **R2 Object Storage**.
2. Klik tombol **Create bucket** $\to$ beri nama: `spotify-vault-storage`.
3. Klik **Create bucket** (biarkan pengaturan lainnya default).

---

## 🚀 2. METODE A: Deploy Otomatis via GitHub Actions (Recommended)

Otomasi CI/CD fullstack sudah disiapkan pada [`.github/workflows/deploy.yml`](file:///.github/workflows/deploy.yml). Setiap kali Anda melakukan `git push` ke branch `main`, GitHub Actions akan:
1. Menjalankan verifikasi tipe TypeScript (`pnpm exec tsc --noEmit`).
2. Menggunakan cache multi-path untuk PNPM store dan `.next/cache`.
3. Mengambil atau auto-discover **D1 Database ID** dari Cloudflare API.
4. Menerapkan migrasi skema dan optimasi indeks database via `scripts/apply-d1-schema.mjs`.
5. Menginjeksi environment variables ke `wrangler.toml [vars]`.
6. Melakukan build fullstack monolith menggunakan `opennextjs-cloudflare build`.
7. Men-deploy aplikasi ke Cloudflare Workers Edge via `cloudflare/wrangler-action@v3`.

### 2.1 Buat Cloudflare API Token
1. Di Cloudflare Dashboard, klik profil Anda di pojok kanan atas $\to$ **My Profile** $\to$ **API Tokens**.
2. Klik **Create Token** $\to$ gunakan template **Edit Cloudflare Workers** (pastikan izin mencakup Workers, D1, dan R2) $\to$ **Create Token**.
3. Salin token API tersebut.

### 2.2 Masukkan Secrets di Repositori GitHub
Buka repositori GitHub Anda $\to$ **Settings** $\to$ **Secrets and variables** $\to$ **Actions** $\to$ **New repository secret**:

| Secret Name | Deskripsi |
| :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | Token API Cloudflare dari langkah 2.1 |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare (ditemukan di sidebar kanan overview) |
| `CLOUDFLARE_D1_DATABASE_ID` | *(Opsional)* UUID Database D1 `spotify-vault-db` |
| `SPOTIFY_CLIENT_ID` | Client ID dari Spotify Developer Dashboard |
| `SPOTIFY_CLIENT_SECRET` | Client Secret dari Spotify Developer Dashboard |
| `AUTH_SECRET` | 32-karakter random string untuk enkripsi session JWT |
| `NEXTAUTH_URL` | URL publik aplikasi (e.g. `https://spotify-dashboard.bhazheng.workers.dev`) |
| `NEXT_PUBLIC_WORKER_URL` | URL publik worker (e.g. `https://spotify-dashboard.bhazheng.workers.dev`) |

### 2.3 Push ke GitHub
```bash
git add .
git commit -m "feat: setup cloudflare fullstack opennext deployment"
git push origin main
```
Pipeline GitHub Actions akan otomatis melakukan deployment dan mempublikasikan dashboard!

---

## 🌐 3. METODE B: Deploy Manual via CLI

Jika ingin men-deploy langsung dari terminal:

```bash
# 1. Login ke Cloudflare
npx wrangler login

# 2. Build fullstack OpenNext
pnpm run build:opennext

# 3. Deploy worker
pnpm run deploy:worker
```

---

## 📦 4. Fitur Ekspor Data Otomatis (`export-data.yml`)

Repositori juga menyediakan workflow manual [`.github/workflows/export-data.yml`](file:///.github/workflows/export-data.yml):
- Buka tab **Actions** di GitHub $\to$ pilih **Export Data - Pull Cloudflare D1 & R2** $\to$ klik **Run workflow**.
- Workflow akan mengunduh dump database D1 (tabel `tracks`, `plays`, `artists`, `albums`) dan manifest object R2, lalu mengunggahnya sebagai artefak ZIP yang dapat langsung diunduh.

