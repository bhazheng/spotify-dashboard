# Panduan Lengkap Deploy Cloudflare Workers, D1 & R2

Panduan ini berisi 2 metode deployment:
1. **Metode A: Melalui Cloudflare Dashboard (GUI Web Dash)**
2. **Metode B: Otomatis via GitHub Actions (CI/CD)**

---

## 🛠️ Persiapan di Cloudflare Dashboard (dash.cloudflare.com)

Sebelum deploy Worker, siapkan **D1 Database** dan **R2 Bucket** terlebih dahulu di dashboard:

### 1. Buat Database D1 di Cloudflare Dashboard
1. Buka [Cloudflare Dashboard](https://dash.cloudflare.com/) $\to$ Pilih akun Anda.
2. Di sidebar kiri, buka menu **Storage & Databases** $\to$ **D1 SQL Database**.
3. Klik tombol **Create database** $\to$ beri nama: `spotify-vault-db`.
4. Setelah dibuat, klik tab **Console** dan salin isi berkas `worker/schema.sql` ke dalam console, lalu klik **Execute** untuk membuat semua tabel (`tracks`, `plays`, `artists`, `albums`).
5. Catat **Database ID** (UUID) yang tertera di halaman D1 tersebut.

### 2. Buat Bucket R2 di Cloudflare Dashboard
1. Di sidebar kiri, buka menu **Storage & Databases** $\to$ **R2 Object Storage**.
2. Klik tombol **Create bucket** $\to$ beri nama: `spotify-vault-storage`.
3. Klik **Create bucket** (biarkan pengaturan lainnya default).

---

## 🌐 METODE A: Deploy Worker via Cloudflare Dashboard (Dash GUI)

Jika Anda ingin deploy langsung tanpa CLI / terminal:

1. Di sidebar dashboard Cloudflare, buka menu **Compute (Workers)** $\to$ **Workers & Pages**.
2. Klik **Create application** $\to$ pilih tab **Pages** atau **Worker** $\to$ **Create Worker**.
3. Beri nama worker: `spotify-vault-worker` $\to$ klik **Deploy**.
4. Setelah ter-deploy:
   * Masuk ke worker tersebut $\to$ buka tab **Settings** $\to$ **Bindings**.
   * Klik **Add** $\to$ pilih **D1 database binding**:
     * Variable name: `DB`
     * D1 database: `spotify-vault-db`
   * Klik **Add** $\to$ pilih **R2 bucket binding**:
     * Variable name: `BUCKET`
     * R2 bucket: `spotify-vault-storage`
   * Klik **Save and Deploy**.
5. Salin URL publik Worker Anda (contoh: `https://spotify-vault-worker.your-subdomain.workers.dev`).

---

## 🚀 METODE B: Deploy Otomatis via GitHub Actions (Recommended)

Otomasi CI/CD sudah disiapkan pada `.github/workflows/deploy-worker.yml`. Setiap kali Anda melakukan `git push` ke branch `main`, GitHub akan otomatis meng-compile dan men-deploy Worker ke Cloudflare.

### 1. Update `worker/wrangler.toml` dengan Database ID Cloud
Ganti `database_id` dengan ID D1 yang Anda dapatkan dari dashboard Cloudflare:
```toml
name = "spotify-vault-worker"
main = "src/index.ts"
compatibility_date = "2024-09-01"

[[d1_databases]]
binding = "DB"
database_name = "spotify-vault-db"
database_id = "PASTE_D1_DATABASE_ID_DARI_DASHBOARD_DISINI"

[[r2_buckets]]
binding = "BUCKET"
bucket_name = "spotify-vault-storage"
```

### 2. Buat Cloudflare API Token
1. Di Cloudflare Dashboard, klik profil Anda di pojok kanan atas $\to$ **My Profile** $\to$ **API Tokens**.
2. Klik **Create Token** $\to$ pilih template **Edit Cloudflare Workers** $\to$ klik **Continue to summary** $\to$ **Create Token**.
3. Salin token tersebut.

### 3. Masukkan Secrets di Repositori GitHub
1. Buka repositori GitHub Anda $\to$ **Settings** $\to$ **Secrets and variables** $\to$ **Actions**.
2. Klik **New repository secret** dan tambahkan 2 secret berikut:
   * `CLOUDFLARE_API_TOKEN`: *(Token API dari langkah 2)*
   * `CLOUDFLARE_ACCOUNT_ID`: *(Dapat dilihat di sidebar kanan dashboard Cloudflare overview)*

### 4. Push ke GitHub
```bash
git add .
git commit -m "feat: setup cloudflare worker d1 r2 deployment"
git push origin main
```
GitHub Actions akan otomatis melakukan deployment!

---

## 🔗 Menghubungkan Frontend Next.js ke Worker Production

Setelah worker aktif dan mendapatkan URL publik:

1. Di repositori Next.js / Vercel / Cloudflare Pages frontend Anda, set Environment Variable:
   ```env
   NEXT_PUBLIC_CLOUDFLARE_WORKER_URL=https://spotify-vault-worker.your-subdomain.workers.dev
   ```
2. Frontend Anda sekarang secara otomatis tersinkronisasi dengan **Cloudflare D1 (SQL) + R2 Storage**!
