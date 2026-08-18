# Product Requirements Document (PRD): Spotify Data Dashboard

## 1. Project Overview
- **Name:** Spotify Data Dashboard
- **Description:** A modern, web-based analytics dashboard that connects to the Spotify Web API using Spotify OAuth 2.0 to give users deep, aesthetic insights into their listening habits, top tracks/artists, audio feature profiles, and recent playback history.
- **Theme/Style:** Gruvbox Dark / Retro-modern Terminal aesthetic using shadcn/ui components and Tailwind CSS.

---

## 2. Goals & Objectives

### 2.1. Primary Goals
- **Year-Round Insights:** Provide users with real-time listening statistics and audio analytics anytime, eliminating the need to wait for yearly recaps like Spotify Wrapped.
- **Deep Audio Analysis:** Translate complex Spotify audio feature metrics (e.g., danceability, valence, energy, acousticness) into intuitive, interactive visual charts.
- **Seamless & Secure Onboarding:** Leverage Spotify's OAuth 2.0 authorization code flow to provide safe, instant access without storing user credentials.

### 2.2. Key Objectives & Success Metrics
- **Performance:** Achieve sub-1 second page transitions when switching between timeframes (short_term, medium_term, long_term) via client-side caching.
- **Security & Privacy:** 100% server-side token management; zero client-side leakage of sensitive tokens or credentials.
- **User Engagement:** Deliver an interactive, visually distinct Gruvbox interface with high accessibility and responsive layout across mobile and desktop devices.

---

## 3. Target Audience

### 3.1. Target Personas
1. **Music Enthusiasts & Data Geeks:**
   - Users who love tracking their listening habits, discovering their true top artists, and analyzing the musical qualities (tempo, valence, energy) of their favorite tracks.
2. **Everyday Spotify Listeners:**
   - Active listeners who enjoy seeing their most-played songs across custom timeframes (last 4 weeks, last 6 months, all-time) and reviewing their recently played queue.
3. **Audiophiles & Curators:**
   - Users who manage extensive playlists and want a consolidated high-level overview of their library and playlist metrics.

---

## 4. Spotify Web API Integration & Endpoints

### 4.1. Authentication & Spotify OAuth 2.0 Flow
- **Protocol:** Spotify OAuth 2.0 (Authorization Code Flow with PKCE / Refresh Token Rotation).
- **Authorization Endpoint:** https://accounts.spotify.com/authorize
- **Token Endpoint:** https://accounts.spotify.com/api/token
- **Implementation Strategy:** Auth.js v5 (NextAuth v5) configured with server-side token management for App Router compatibility.
- **Required OAuth 2.0 Scopes:**
  - user-read-private: Access profile info (name, country, subscription type, avatar).
  - user-read-email: Access user's email address.
  - user-top-read: Access user's top artists and top tracks.
  - user-read-recently-played: Access user's recently played tracks (last 50 items).
  - user-read-playback-state: (Optional) Read currently playing track and device state.
  - playlist-read-private: Access public and private playlists.

### 4.2. Targeted Endpoints & Data Models
(Utilizing @types/spotify-api for strict TypeScript definitions)

| Feature | Endpoint | Method | Response Structure / Fields Used |
| :--- | :--- | :--- | :--- |
| **Current User Profile** | /v1/me | GET | display_name, email, images[], ollowers.total, product (premium/free), external_urls.spotify |
| **Top Tracks** | /v1/me/top/tracks | GET | items[] (
ame, lbum.images[], rtists[], duration_ms, popularity, external_urls.spotify), 	otal |
| **Top Artists** | /v1/me/top/artists | GET | items[] (
ame, images[], genres[], popularity, ollowers.total, external_urls.spotify), 	otal |
| **Recently Played** | /v1/me/player/recently-played | GET | items[] (	rack, played_at, context), limit |
| **Track Audio Features** | /v1/audio-features | GET | Array of audio feature objects: cousticness, danceability, energy, instrumentalness, liveness, alence, 	empo |
| **User Playlists** | /v1/me/playlists | GET | items[] (
ame, images[], 	racks.total, public, id) |

---

## 5. Core Features & User Stories

### 5.1. User Profile Header
- Display avatar, display name, follower count, country, and account type (premium vs ree).
- Link to user's Spotify profile page.

### 5.2. Top Items Explorer (Artists & Tracks)
- **Time Range Selector:**
  - short_term (~last 4 weeks)
  - medium_term (~last 6 months)
  - long_term (~all time / calculated over several years)
- **Top Artists View:** Grid of artist cards displaying profile photos, rank, genre tags, and popularity score.
- **Top Tracks View:** Ranked track list with album artwork, title, artists, duration, and popularity indicator.

### 5.3. Audio Features & Taste Analysis (Charts)
- Aggregate the audio features for the user's top tracks via the /v1/audio-features endpoint.
- **Bento Box Layout:** A highly aesthetic, terminal-inspired grid combining:
  - **Radar Chart:** Visualizes average Acousticness, Danceability, Energy, Valence, and Instrumentalness.
  - **KPI Cards:** Highlights extreme metrics (e.g., "Most Energetic Track", "Happiest Track", "Average Tempo / BPM").

### 5.4. Recently Played Timeline
- Display the last 20–50 listened tracks with exact timestamps (e.g., "Played 15 minutes ago").
- Include album art, track duration, and direct Spotify links.

### 5.5. Playlist Overview
- Showcase user's created/followed playlists with cover art and total track count.

---

## 6. Technical Architecture

### 6.1. Tech Stack
- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS v4 + 	w-animate-css
- **UI Library:** shadcn/ui (Radix / Base UI)
- **Aesthetic:** Gruvbox Dark Palette (globals.css)
- **Visualizations:** shadcn/ui Chart components (built on Recharts)
- **Auth/Session:** Auth.js v5 (NextAuth) with Spotify OAuth 2.0 Provider & JWT token refresh handling.
- **Data Fetching & State:** TanStack Query v5 (React Query) for robust client-side caching of time-range requests.
- **Types:** @types/spotify-api
- **Package Manager:** pnpm

### 6.2. State Management & Data Fetching (Session Caching)
- **RSC:** Use React Server Components for initial shell and protected route validation.
- **TanStack Query (Cache per Session):** Responses for time ranges (short_term, medium_term, long_term) and audio features are cached in TanStack Query for the duration of the user's session. Switching tabs will trigger instant cache hits, preventing redundant API calls and mitigating rate limits.

---

## 7. Security & Rate Limiting
- **OAuth 2.0 Security:** Access and refresh tokens are managed server-side inside encrypted JWT sessions; CLIENT_SECRET is never exposed to the client.
- **Token Refresh Loop:** Transparent token renewal using Spotify's OAuth 2.0 token endpoint before access token expiration via Auth.js callbacks.
- **Rate Limit Interceptor:** Implement an API utility wrapper that intercepts 429 Too Many Requests responses, reads the Retry-After header, and gracefully degrades the UI or queues retries to prevent application crashes.

---

## 8. Milestones & Implementation Plan
1. **Phase 1: Authentication & Layout Setup**
   - Install Auth.js v5, TanStack Query, and @types/spotify-api.
   - Configure Spotify OAuth 2.0 flow with refresh token rotation.
   - Implement Gruvbox-themed Shell (Navbar, Profile Avatar, Login/Logout buttons).
2. **Phase 2: Core Data Fetching Services**
   - Create typed API client helper with 429 Rate Limit interception.
   - Implement TanStack Query hooks for /v1/me, /v1/me/top/*, and /v1/audio-features.
3. **Phase 3: Interactive Dashboard UI & Charts**
   - Build Top Artists / Tracks grid with time-range tab filters (powered by cached queries).
   - Implement Bento Box layout for Radar charts and KPI metrics.
4. **Phase 4: Optimization & Deployment**
   - Add loading skeletons, error boundaries, and responsive design polish.
