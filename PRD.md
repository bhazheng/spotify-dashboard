# Product Requirements Document (PRD): Spotify Data Dashboard

## 1. Project Overview
- **Name:** Spotify Data Dashboard
- **Description:** A modern, web-based analytics dashboard that connects to the Spotify Web API to give users deep, aesthetic insights into their listening habits, top tracks/artists, audio feature profiles, and recent playback history.
- **Theme/Style:** Gruvbox Dark / Retro-modern Terminal aesthetic using shadcn/ui components and Tailwind CSS.

---

## 2. Spotify Web API Integration & Endpoints

### 2.1. Authentication & Spotify OAuth 2.0 Flow
- **Protocol:** Spotify OAuth 2.0 (Authorization Code Flow with PKCE / Refresh Token Rotation).
- **Authorization Endpoint:** `https://accounts.spotify.com/authorize`
- **Token Endpoint:** `https://accounts.spotify.com/api/token`
- **Implementation Strategy:** NextAuth.js (Auth.js) Spotify OAuth 2.0 Provider configured with server-side token management.
- **Required OAuth 2.0 Scopes:**
  - `user-read-private`: Access profile info (name, country, subscription type, avatar).
  - `user-read-email`: Access user's email address.
  - `user-top-read`: Access user's top artists and top tracks.
  - `user-read-recently-played`: Access user's recently played tracks (last 50 items).
  - `user-read-playback-state`: (Optional) Read currently playing track and device state.
  - `playlist-read-private`: Access public and private playlists.

### 2.2. Targeted Endpoints & Data Models

| Feature | Endpoint | Method | Response Structure / Fields Used |
| :--- | :--- | :--- | :--- |
| **Current User Profile** | `/v1/me` | `GET` | `display_name`, `email`, `images[]`, `followers.total`, `product` (premium/free), `external_urls.spotify` |
| **Top Tracks** | `/v1/me/top/tracks` | `GET` | `items[]` (`name`, `album.images[]`, `artists[]`, `duration_ms`, `popularity`, `external_urls.spotify`), `total` |
| **Top Artists** | `/v1/me/top/artists` | `GET` | `items[]` (`name`, `images[]`, `genres[]`, `popularity`, `followers.total`, `external_urls.spotify`), `total` |
| **Recently Played** | `/v1/me/player/recently-played` | `GET` | `items[]` (`track`, `played_at`, `context`), `limit` |
| **Track Audio Features** | `/v1/audio-features` | `GET` | Array of audio feature objects: `acousticness`, `danceability`, `energy`, `instrumentalness`, `liveness`, `valence`, `tempo` |
| **User Playlists** | `/v1/me/playlists` | `GET` | `items[]` (`name`, `images[]`, `tracks.total`, `public`, `id`) |

---

## 3. Core Features & User Stories

### 3.1. User Profile Header
- Display avatar, display name, follower count, country, and account type (`premium` vs `free`).
- Link to user's Spotify profile page.

### 3.2. Top Items Explorer (Artists & Tracks)
- **Time Range Selector:**
  - `short_term` (~last 4 weeks)
  - `medium_term` (~last 6 months)
  - `long_term` (~all time / calculated over several years)
- **Top Artists View:** Grid of artist cards displaying profile photos, rank, genre tags, and popularity score.
- **Top Tracks View:** Ranked track list with album artwork, title, artists, duration, and popularity indicator.

### 3.3. Audio Features & Taste Analysis (Charts)
- Aggregate the audio features for the user's top tracks via the `/v1/audio-features` endpoint.
- **Radar Chart:** Visualizes average Acousticness, Danceability, Energy, Valence, and Instrumentalness.
- **Bento Card / Bar Chart:** Highlights extreme metrics (e.g., "Most Energetic Track", "Happiest Track", "Average Tempo / BPM").

### 3.4. Recently Played Timeline
- Display the last 20–50 listened tracks with exact timestamps (e.g., "Played 15 minutes ago").
- Include album art, track duration, and direct Spotify links.

### 3.5. Playlist Overview
- Showcase user's created/followed playlists with cover art and total track count.

---

## 4. Technical Architecture

### 4.1. Tech Stack
- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS v4 + `tw-animate-css`
- **UI Library:** shadcn/ui (Radix / Base UI)
- **Aesthetic:** Gruvbox Dark Palette (`globals.css`)
- **Visualizations:** shadcn/ui Chart components (built on Recharts)
- **Auth/Session:** NextAuth.js (Auth.js) with Spotify OAuth 2.0 Provider & JWT token refresh handling.
- **Package Manager:** `pnpm` / `bun`

### 4.2. State Management & Data Fetching
- Use React Server Components (RSC) where possible for initial data loading.
- Use client-side caching (e.g., SWR or TanStack Query) for switching between time ranges (`short_term`, `medium_term`, `long_term`) without redundant API calls.

---

## 5. Security & Rate Limiting
- **OAuth 2.0 Security:** Access and refresh tokens are managed server-side inside encrypted JWT sessions; `CLIENT_SECRET` is never exposed to the client.
- **Token Refresh Loop:** Transparent token renewal using Spotify's OAuth 2.0 token endpoint before access token expiration.
- **Error Handling:** Gracefully handle Spotify API rate limit responses (`429 Too Many Requests`) using the `Retry-After` header.

---

## 6. Milestones & Implementation Plan
1. **Phase 1: Authentication & Layout Setup**
   - Configure Spotify OAuth 2.0 via NextAuth.js.
   - Implement Gruvbox-themed Shell (Navbar, Profile Avatar, Login/Logout buttons).
2. **Phase 2: Core Data Fetching Services**
   - Create typed API client helper functions for `/v1/me`, `/v1/me/top/*`, `/v1/me/player/recently-played`, and `/v1/audio-features`.
3. **Phase 3: Interactive Dashboard UI & Charts**
   - Build Top Artists / Tracks grid with time-range tab filters.
   - Implement Radar and Bar charts for audio feature analysis using shadcn/ui charts.
4. **Phase 4: Optimization & Deployment**
   - Add loading skeletons, error states, and responsive design polish.
