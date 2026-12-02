@AGENTS.md

# Claude Code Project Notes

- **Stack:** SvelteKit 2 + Svelte 5 (`frontend-svelte/`) backed by a Rust `workers-rs` 0.5 Cloudflare Worker (`backend-rs/`) and pure-Rust compute crate (`spotify-vault-compute` in `backend-rs/crates/compute/`).
- **Auth:** `sv_session` HMAC-SHA256 JWT cookie with strict 24-hour (`86400`s) expiration in `backend-rs/src/auth.rs`, proxied through `frontend-svelte/src/hooks.server.ts` via the `BACKEND` Service Binding.
- **UI & Reactivity:** Gruvbox Flat Glass OS (`DESIGN.md`), `lucide-svelte` icons, `untrack()` inside Svelte 5 `$effect` for async waterfalls, and 3-way staggered chart waves in `ProgressiveVaultAnalytics.svelte`.
