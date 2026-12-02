@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0"
set "MODE=%~1"
if "%MODE%"=="" set "MODE=dev"

where node >nul 2>nul || (
  echo [soundwave] ERROR: node not found. Install Node.js 20+ from https://nodejs.org
  exit /b 1
)
where pnpm >nul 2>nul || (
  echo [soundwave] ERROR: pnpm not found. Run "corepack enable" or "npm install -g pnpm"
  exit /b 1
)
where cargo >nul 2>nul || (
  echo [soundwave] ERROR: cargo not found. Install Rust from https://rustup.rs
  exit /b 1
)
where wasm-bindgen >nul 2>nul || (
  echo [soundwave] ERROR: wasm-bindgen not found. Install v0.2.130 from https://github.com/wasm-bindgen/wasm-bindgen/releases
  exit /b 1
)

if not exist "node_modules" (
  echo [soundwave] Installing root dependencies...
  call pnpm install || exit /b 1
)

if not exist "frontend-svelte\node_modules" (
  echo [soundwave] Installing frontend-svelte dependencies...
  call pnpm --dir frontend-svelte install || exit /b 1
)

if not exist "backend-rs\.dev.vars" (
  if exist ".env.local" (
    echo [soundwave] Copying .env.local to backend-rs\.dev.vars...
    copy /Y ".env.local" "backend-rs\.dev.vars" >nul
  ) else (
    echo [soundwave] WARNING: backend-rs\.dev.vars not found. Copy .env.example to backend-rs\.dev.vars and configure Spotify OAuth keys.
  )
)

if not exist "backend-rs\.wrangler\state\v3\d1" (
  echo [soundwave] Initializing local Cloudflare D1 schema...
  call pnpm run init:d1 || exit /b 1
)

if /I "%MODE%"=="dev" (
  echo [soundwave] Starting SvelteKit ^(http://127.0.0.1:3000^) + Rust Cloudflare Worker ^(http://127.0.0.1:8787^)...
  call pnpm run dev
  exit /b %ERRORLEVEL%
)

if /I "%MODE%"=="build" (
  echo [soundwave] Building Rust WASM worker and SvelteKit Cloudflare bundle...
  call pnpm run build
  exit /b %ERRORLEVEL%
)

if /I "%MODE%"=="check" (
  echo [soundwave] Running Svelte typecheck...
  call pnpm run check || exit /b 1
  echo [soundwave] Running Rust workspace tests...
  rustup toolchain list | findstr /C:"stable-x86_64-pc-windows-gnu" >nul 2>nul
  if !ERRORLEVEL! EQU 0 (
    cargo +stable-x86_64-pc-windows-gnu test --manifest-path backend-rs\Cargo.toml --workspace
  ) else (
    cargo test --manifest-path backend-rs\Cargo.toml --workspace
  )
  exit /b !ERRORLEVEL!
)

if /I "%MODE%"=="init-d1" (
  echo [soundwave] Applying backend-rs\schema.sql to local D1...
  call pnpm run init:d1
  exit /b %ERRORLEVEL%
)

echo Usage: run.bat [dev^|build^|check^|init-d1]
exit /b 1
