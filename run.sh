#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

MODE="${1:-dev}"

info() { printf '\033[1;32m[soundwave]\033[0m %s\n' "$1"; }
warn() { printf '\033[1;33m[soundwave]\033[0m %s\n' "$1"; }
err()  { printf '\033[1;31m[soundwave]\033[0m %s\n' "$1" >&2; }

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    err "Missing required tool: $1 â€” $2"
    exit 1
  fi
}

require_cmd node "Install Node.js 20+ from https://nodejs.org"
require_cmd pnpm "Enable via 'corepack enable' or 'npm install -g pnpm'"
require_cmd cargo "Install Rust from https://rustup.rs"
require_cmd wasm-bindgen "Install matching wasm-bindgen-cli (v0.2.130) from https://github.com/wasm-bindgen/wasm-bindgen/releases"

# Ensure wasm32 target is present when rustup is available
if command -v rustup >/dev/null 2>&1; then
  if ! rustup target list --installed | grep -q "wasm32-unknown-unknown"; then
    info "Adding Rust target wasm32-unknown-unknown..."
    rustup target add wasm32-unknown-unknown
  fi
fi

# Install JS dependencies if missing
if [ ! -d "$ROOT_DIR/node_modules" ]; then
  info "Installing root dependencies..."
  pnpm install
fi

if [ ! -d "$ROOT_DIR/frontend-svelte/node_modules" ]; then
  info "Installing frontend-svelte dependencies..."
  pnpm --dir frontend-svelte install
fi

# Ensure backend-rs/.dev.vars exists for local Wrangler secrets
if [ ! -f "$ROOT_DIR/backend-rs/.dev.vars" ]; then
  if [ -f "$ROOT_DIR/.env.local" ]; then
    info "Copying .env.local -> backend-rs/.dev.vars for local Rust Worker..."
    cp "$ROOT_DIR/.env.local" "$ROOT_DIR/backend-rs/.dev.vars"
  else
    warn "backend-rs/.dev.vars not found. Copy .env.example to backend-rs/.dev.vars and fill in Spotify OAuth credentials."
  fi
fi

# Auto-initialize local D1 SQLite database on first run
if [ ! -d "$ROOT_DIR/backend-rs/.wrangler/state/v3/d1" ]; then
  info "Initializing local Cloudflare D1 schema..."
  pnpm run init:d1
fi

case "$MODE" in
  dev)
    info "Starting SvelteKit (http://127.0.0.1:3000) + Rust Cloudflare Worker (http://127.0.0.1:8787)..."
    exec pnpm run dev
    ;;
  build)
    info "Building Rust WASM worker and SvelteKit Cloudflare bundle..."
    exec pnpm run build
    ;;
  check)
    info "Running Svelte typecheck and Rust workspace tests..."
    pnpm run check
    cargo test --manifest-path backend-rs/Cargo.toml --workspace
    ;;
  init-d1)
    info "Applying backend-rs/schema.sql to local D1..."
    exec pnpm run init:d1
    ;;
  *)
    echo "Usage: ./run.sh [dev|build|check|init-d1]"
    exit 1
    ;;
esac
