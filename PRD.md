# Product Requirements Document (PRD): Spotify Data Dashboard

## 1. Project Overview
**Name:** Spotify Data Dashboard  
**Description:** A web application that connects to the Spotify Web API to provide users with deep, visual insights into their music listening habits, beyond what the standard Spotify app provides (similar to Spotify Wrapped, but available year-round).

## 2. Goals & Objectives
- Provide users with an interactive, visually appealing dashboard to explore their Spotify data.
- Ensure a seamless and secure authentication flow using Spotify's OAuth 2.0.
- Present complex audio feature data (e.g., danceability, energy, valence) in easy-to-understand charts.
- Deliver a responsive experience that works well on both desktop and mobile devices.

## 3. Target Audience
- Spotify users interested in their listening statistics.
- Music enthusiasts who want to analyze the audio features of their favorite tracks.
- Users who enjoy sharing their music taste on social media.

## 4. Core Features (MVP)
### 4.1. Authentication
- **Spotify Login:** Users must authenticate via Spotify OAuth 2.0 to grant the app read-only access to their data.
- **Session Management:** Securely handle access and refresh tokens.

### 4.2. User Profile Overview
- Display user's profile image, display name, follower count, and a link to their public Spotify profile.

### 4.3. Top Statistics (Time Ranges: 4 weeks, 6 months, All-time)
- **Top Artists:** Grid or list view of the user's most listened-to artists.
- **Top Tracks:** List of the user's most listened-to tracks with album art, track name, and artist name.

### 4.4. Recently Played
- A timeline or list of the user's most recently played tracks with timestamps.

### 4.5. Data Visualization (Audio Features)
- Use charts (Radar, Bar, or Pie) to visualize the average "Audio Features" (e.g., Acousticness, Danceability, Energy, Instrumentalness, Valence) of the user's top tracks.

### 4.6. Playlists
- View the user's public and private playlists (if scope is granted).

## 5. Technical Requirements
### 5.1. Recommended Tech Stack
- **Frontend Framework:** Next.js (React) for SSR and seamless API routing.
- **Styling:** Tailwind CSS for rapid, responsive UI development.
- **UI Components:** shadcn/ui (provides accessible, customizable components via Radix UI).
- **Data Fetching:** React Query or SWR for caching and state management.
- **Data Visualization:** shadcn/ui charts (built on top of Recharts) for displaying audio features.
- **Authentication:** NextAuth.js (Auth.js) configured with the Spotify Provider.
- **API:** Official Spotify Web API.

### 5.2. Spotify API Scopes Required
- `user-read-private`
- `user-read-email`
- `user-top-read`
- `user-read-recently-played`
- `playlist-read-private`

## 6. Non-Functional Requirements
- **Performance:** Fast initial load times; gracefully handle API rate limits from Spotify.
- **Security:** Do not store Spotify access tokens in a database (unless necessary for background tasks); use secure HTTP-only cookies for sessions.
- **Accessibility:** Ensure high contrast, screen reader compatibility, and keyboard navigation.

## 7. Milestones & Phased Rollout
- **Phase 1: Foundation.** Project setup, NextAuth integration, basic routing.
- **Phase 2: Data Fetching.** Implement Spotify API calls for Profile, Top Artists, and Top Tracks.
- **Phase 3: UI/UX & Visualization.** Build the dashboard layout, integrate charting libraries, and style the components.
- **Phase 4: Polish & Deploy.** Error handling, loading states, responsive design tweaks, and deployment (e.g., to Vercel).

## 8. Open Questions / Next Steps
- Do we want to allow users to generate shareable images of their stats?
- Should we include a feature to create a new playlist directly from top tracks?
- Will we use a specific UI component library (like shadcn/ui) to speed up development?
