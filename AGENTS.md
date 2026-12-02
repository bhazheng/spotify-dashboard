# Spotify Dashboard & Lifetime Audio Vault OS - Agent Guide

## 1. Project Context & Architecture
- **Frontend:** SvelteKit 2 (`@sveltejs/kit`) + Svelte 5 (Runes: `$state`, `$derived`, `$effect`, `$props`, `untrack`) + Tailwind CSS v4 + `lucide-svelte` in `frontend-svelte/`
- **Frontend Edge Adapter:** `@sveltejs/adapter-cloudflare` deploying `spotify-dashboard-svelte` (`frontend-svelte/wrangler.toml`) with a Cloudflare Service Binding (`BACKEND` -> `spotify-vault-worker`)
- **Backend Edge Worker:** Rust `workers-rs` (`worker` 0.5 + `wasm-bindgen`) compiled to `wasm32-unknown-unknown` in `backend-rs/` (`spotify-vault-worker`)
- **Analytics & ML Engine:** Pure-Rust workspace crate `spotify-vault-compute` (`backend-rs/crates/compute/`) housing all 9 statistical/ML models and analytics aggregators
- **Database:** Cloudflare D1 Serverless SQLite (`backend-rs/schema.sql`) with `PRAGMA foreign_keys = ON` and covering index (`idx_plays_user_timestamp_ms`)
- **Storage:** Cloudflare R2 (`spotify-vault-storage`, `BUCKET` binding) for raw ZIP backups (`backups/${userId}/`) and cached ML models (`models/${userId}/`)
- **Design System:** Material Design 3 Expressive (documented in [`DESIGN.md`](file:///DESIGN.md))

## 2. Coding Conventions & Architecture Rules
1. **Design Tokens (Material Design 3 Expressive):**
   - Dark tonal surfaces: `#111412` (Surface), `#0c0f0d` (Container Lowest), `#191d1a` (Container Low), `#1d211e` (Container), `#272c28` (Container High), `#323733` (Container Highest), with `1px` `Outline Variant` hairlines (`#404942`/40).
   - **Typography & Organic Radii:** `Plus Jakarta Sans` (`font-bold tracking-tight` headings, sans prose) + `JetBrains Mono` (`tabular-nums` telemetry readouts), paired with `28px` hero cards, `20px` nested cards, `full` pills, and spring-physics shape morphing (`cubic-bezier(0.34, 1.56, 0.64, 1)`).
   - **Expressive Chromatics & Pills:** Primary Spring Mint (`#6de09f` / container `#00522f` with `#8afdb9`), Secondary Periwinkle (`#b7c4ff`), Tertiary Warm Coral (`#ffb599`), Marigold (`#ffd97d`), Orchid (`#f2a2e8`), Sky Cyan (`#7ad4f0`), and Soft Red-Coral (`#ffb4ab`).
   - **No Emoticons:** Exclusively use `lucide-svelte` vector SVG icons.
2. **Strict 1-Day Session Expiration (`sv_session`):**
   - Authentication in `backend-rs/src/auth.rs` issues an HMAC-SHA256 (`HS256`) JWT stored in the `sv_session` HTTP-only cookie (`SameSite=Lax; Path=/; Max-Age=86400`).
   - Tokens strictly expire 24 hours (`86,400` seconds) after `created_at`. Expired or invalid tokens are rejected and the `sv_session` cookie is cleared immediately.
3. **SvelteKit Proxy & Service Binding (`frontend-svelte/src/hooks.server.ts`):**
   - All `/api/*` requests are proxied by SvelteKit to `event.platform?.env?.BACKEND` (Cloudflare Service Binding) in production or `http://127.0.0.1:8787` in local development.
   - Forward `X-Forwarded-Host` and `X-Forwarded-Proto` headers and pass `redirect: 'manual'` so `302` OAuth redirects and multiple `Set-Cookie` headers (`getSetCookie()`) reach the browser intact.
   - Never expose Spotify `client_secret` or D1 admin secrets to the browser.
4. **Svelte 5 `$effect` + `untrack()` Rule:**
   - In Svelte 5 components (`VaultDashboard.svelte`, `ProgressiveVaultAnalytics.svelte`, `BehavioralAiHub.svelte`), read reactive inputs (`authStore.authenticated`, `dateRange`, `sortBy`, `refreshKey`, `ready`) synchronously at the top of `$effect`, then wrap async fetching and internal `$state` updates inside `untrack(() => { ... })` with an `AbortController` cleanup function (`return () => controller.abort()`).
   - Never trigger reactive `$state` reads/writes inside an async `$effect` callback without `untrack()`, or infinite re-runs will occur.
5. **Dedicated 1 REST API per Chart:**
   - Every analytics chart and data list has its own dedicated endpoint (`/api/vault/stats`, `/api/vault/top-artists`, `/api/vault/top-tracks`, `/api/vault/analytics/:chart`).
6. **Sequential Waterfall & 3-Way Staggered Chart Waves:**
   - Vault UI loading executes in prioritized stages to protect Cloudflare Worker CPU budgets:
     1. Summary KPI (`/api/vault/stats`)
     2. 40ms micro-delay -> Top Artists & Top Tracks in parallel
     3. 40ms micro-delay -> `ProgressiveVaultAnalytics` hydrates cached charts from `sessionStorage` (`sv_chart_v1_`, 10m TTL), then dispatches uncached charts in **staggered waves of 3 concurrent requests** (`WAVE_SIZE = 3`) via `runStaggeredQueue`.
7. **4-Tier Cache-First Strategy:**
   - Backend GET endpoints enforce: **L1** Hot Isolate Memory (`thread_local!` `ISOLATE_PLAYS_CACHE`, 15m TTL) -> **L2** Cloudflare Edge CDN (`Cache::default()`) -> **L3** Cloudflare R2 Read-Through (`models/${userId}/${model}.json`) -> **L4** Cloudflare D1 SQL Pushdown / 10k-row Batched Fallback.
8. **Batched D1 Querying & Cooperative Yielding:**
   - `load_plays_batched` extracts rows in `10,000`-row chunks (`D1_PLAY_CHUNK_SIZE = 10_000`) and yields to the event loop between chunks (`Delay::from(Duration::from_millis(0)).await`).
   - Multi-row inserts (`build_multi_row_insert`) respect D1's 100-bind-variable limit (`<= 90` bind variables per statement).
9. **Database Security:**
   - Direct SQL and table CRUD routes (`/query`, `/api/query`, `/api/d1/query`, `/rest/:table`, `/api/rest/:table`) must validate `X-Secret-Key`, `X-D1-Secret`, or `Authorization: Bearer` against `D1_REST_SECRET` / `AUTH_SECRET`.
10. **Environment Variables & Secrets:**
    - Never commit `.dev.vars` or real credentials. Use `backend-rs/.dev.vars` locally (gitignored) and `wrangler secret put` in production.

## 3. Essential Commands
- **Initialize Local D1 Schema:**
  `cd backend-rs && npx wrangler d1 execute spotify-vault-db --local --file=schema.sql`
- **Start Rust Worker (Local `:8787`):**
  `cd backend-rs && npx wrangler dev --port 8787`
- **Start SvelteKit Frontend (Local `:3000`):**
  `pnpm --dir frontend-svelte dev`
- **Build & Test Rust Compute + Worker:**
  `cd backend-rs && cargo test --workspace && node build-worker.mjs`
- **Typecheck & Build SvelteKit Frontend:**
  `pnpm --dir frontend-svelte check && pnpm --dir frontend-svelte build`
- **Deploy to Cloudflare (Backend first, then Frontend):**
  `cd backend-rs && npx wrangler deploy`
  `cd frontend-svelte && pnpm build && npx wrangler deploy`
- **Run E2E Tests:**
  `npx playwright test`
