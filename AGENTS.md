<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Spotify Dashboard & Lifetime Audio Vault OS - Agent Guide

## 1. Project Context & Architecture
- **Framework:** Next.js 16.3.1 (App Router, Turbopack) & React 19.2.8
- **Edge Runtime:** Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`)
- **Database:** Cloudflare D1 Serverless SQLite (`worker/schema.sql`) with `PRAGMA foreign_keys = ON` and covering indexes (`idx_plays_covering_analytics`)
- **Storage:** Cloudflare R2 (`spotify-vault-storage`) for raw archives and ML models
- **Design System:** Gruvbox Flat Glass OS (documented in `DESIGN.md`)
- **Machine Learning:** 9 server-side statistical & ML models located in `src/server/ml/`

## 2. Coding Conventions & Architecture Rules
1. **Design Tokens:** Follow the **Gruvbox Flat Glass OS** spec:
   - Frosted acrylic panels: `rgba(40, 40, 40, 0.65)` with `backdrop-filter: blur(16px)` and 1px hairline border `rgba(235, 219, 178, 0.08)`.
   - **Solid Filled Pills Rule:** Active toggles/badges use solid `#fabd2f` with dark `#282828` text. Inactive pills use translucent white border.
   - **No Emoticons:** Exclusively use Lucide vector SVG icons.
2. **Strict 1-Day Session Expiration:** User authentication sessions must strictly expire after 24 hours (`maxAge: 86400`). Expired tokens must be invalidated immediately.
3. **Dedicated 1 REST API per Chart:** Every analytics chart and data list (Top Artists, Top Tracks, Velocity, Calendar, etc.) must have its own dedicated, individual REST API endpoint (`/api/vault/analytics/[chart]`, `/api/vault/top-artists`, `/api/vault/top-tracks`).
4. **Sequential Staggered Queue Loading:** Vault UI data loading must be executed in an orderly, prioritized queue with micro-delays (Summary KPI -> Top Artists -> Top Tracks -> Staged Progressive Charts) to prevent CPU limit exhaustion on edge isolates.
5. **Cache-First Strategy:** All Vault GET APIs must enforce the 4-tier caching hierarchy (`Hot Isolate Memory` -> `Cloudflare Edge CDN` -> `VaultServerCache Plays` -> `D1 Batched Fallback`).
6. **Uncapped Batched Database Querying:** Database extraction must query in 10,000-item chunks using cooperative microtask queue yielding (`yieldToQueue` / `setTimeout(0)`) and zero-allocation numeric timestamps to stay strictly under the 50ms edge CPU ceiling.
7. **API Standard:** All server REST endpoints must return RFC-compliant `RestResponse` (`src/server/rest/response.ts`).
8. **Database Security:** Direct SQL routes (`/query`, `/api/d1/query`, `/rest/*`) must validate `X-Secret-Key` / `X-D1-Secret`.
9. **Environment Variables:** Never commit real secrets; use `.env.example` as the canonical template.

## 3. Essential Commands
- `pnpm run dev` - Start Next.js (`:3000`) and Miniflare Worker (`:8787`) concurrently
- `pnpm run init:d1` - Initialize local SQLite D1 tables and indexes
- `pnpm run build` - Next.js production build
- `pnpm run build:opennext` - Build OpenNext Cloudflare bundle
- `npx playwright test` - Run end-to-end testing suite
