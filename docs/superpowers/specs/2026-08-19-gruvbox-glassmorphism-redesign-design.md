# Design Spec: Gruvbox Glass OS Redesign (Apple Music Liquid Acrylic + Industrial Precision)

## 1. Vision & Goals
Transform the Spotify Analytics Dashboard into **"Gruvbox Glass OS"** — an immersive, pro-audio workstation interface blending **macOS Sonoma / Apple Music Liquid Acrylic Glassmorphism** with **Gruvbox Industrial High-Precision Telemetry**.

### Key Outcomes:
- **Visual Impact**: Deep frosted glass layers (`backdrop-blur-24`, specular highlights, inner bevel lighting, glowing warm Gruvbox ambient light orbs).
- **Pro Workstation Architecture**: Persistent left translucent acrylic sidebar (`SidebarNav`), fluid main glass workspace (`MainViewport`), and sticky bottom acrylic playback bar (`NowPlayingBar`).
- **High-Precision Telemetry**: Interactive SVG Taste Radar, BPM pulse meters, monospaced endpoint telemetry badges, 30s live audio preview audio engine with animated frequency equalizers, and instant catalog search.

---

## 2. Visual Design System & Design Tokens

### 2.1 Color Palette (Gruvbox Chromatic Accents)
- **Base Background**: Deep Obsidian `#1d2021` / `oklch(0.18 0.015 65)`
- **Glass Panel Surface**: `rgba(35, 35, 35, 0.65)` with `backdrop-filter: blur(24px) saturate(190%)`
- **Border & Specular**: `1px solid rgba(255, 255, 255, 0.09)`, `box-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.12), 0 12px 36px -8px rgba(0, 0, 0, 0.45)`
- **Accents**:
  - `primary`: Gruvbox Bright Green `#b8bb26` (Active sync, live playback, success)
  - `secondary`: Gruvbox Bright Aqua `#83a598` (Playlists, acousticness, links)
  - `accent`: Gruvbox Bright Orange `#fe8019` (Radar telemetry, energy peak, highlights)
  - `yellow`: Gruvbox Bright Yellow `#fabd2f` (BPM, discovery badges)
  - `destructive`: Gruvbox Bright Red `#fb4934` (Peak energy velocity, sign out)

### 2.2 Typography
- **Headings & Body**: Modern geometric sans (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) with tight letter-spacing.
- **Data & Telemetry**: High-precision monospace (`ui-monospace, "Fira Code", monospace`) for BPM, time durations, percentages, API paths, and raw Spotify metrics.

### 2.3 Ambient Lighting Layer
- Soft floating ambient blurred glowing spheres (`w-96 h-96 rounded-full blur-[120px] opacity-25 fixed pointer-events-none`) diffusing warm amber, aqua, and emerald tones behind frosted cards.

---

## 3. Architecture & Component Structure

### 3.1 App Layout Shell (`src/app/page.tsx` & `src/components/sidebar-nav.tsx`)
- **Desktop (>= 1024px)**:
  - Fixed left acrylic sidebar (`w-64` or `w-72`) with brand glyph, audio equalizer animation, user profile capsule, navigation sections, telemetry status, and Demo/Live sync toggle.
  - Scrollable main viewport displaying selected view or unified multi-section dashboard with smooth section scrolling.
  - Persistent bottom acrylic playback dock.
- **Mobile / Tablet (< 1024px)**:
  - Top glass header bar with hamburger menu trigger opening an animated frosted navigation sheet/drawer.

### 3.2 Component Redesigns
1. **`SidebarNav` (`src/components/sidebar-nav.tsx`)** [NEW]:
   - App branding with live audio equalizer logo.
   - User capsule displaying avatar, display name, account tier (`premium`/`free`), and live connection badge.
   - Navigation links with active indicator pills (`Overview`, `Audio Telemetry`, `Top Items`, `Discovery`, `Library & History`).
   - System telemetry status footer (`API: 200 OK`, `Engine: PKCE`, `Audio: Ready`).
2. **`AudioFeaturesBento` (`src/components/audio-features-bento.tsx`)**:
   - Interactive SVG Taste Radar polygon with glowing vertex beacons and live metric labels.
   - Tempo/BPM dial with pulsing heartbeat animation.
   - Perceptual acoustic telemetry cards with glass tooltips.
3. **`TopTracks` & `TopArtists` (`src/components/top-tracks.tsx`, `src/components/top-artists.tsx`)**:
   - Glass tabs for `4 Weeks`, `6 Months`, `All Time` with `motion/react` layoutId pill transition.
   - Interactive audio preview button on album art triggering 30s preview and audio equalizer animation.
   - Monospace tabular data with hover glass glow.
4. **`NowPlayingBar` (`src/components/now-playing-bar.tsx`)**:
   - Bottom docked liquid acrylic glass player with real-time second-by-second progress interpolation.
   - Play/Pause/Skip controls, volume indicator, device icon badge, and Spotify deep link.
5. **`SpotifySearchBox` & `RecommendationsView`**:
   - Instant search input with debounced query and glass results grid.
   - Algorithmic recommendation generator with acoustic tuning sliders.
6. **`HistoryAndPlaylists` & `LibraryAndSaved`**:
   - High-precision translucent data tables with hover spotlighting and relative timestamps.
7. **`GenreCloud` & `DiscoverSection`**:
   - Sound spectrum pills and curated new releases cards with frosted glass overlay.

---

## 4. Animation & Interaction Specifications
- **Motion React**: Spring physics `transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] }`.
- **Layout Animations**: `layoutId` on tab triggers and active nav items.
- **Hover Micro-interactions**: `hover:translate-y-[-2px]`, `hover:border-primary/40`, and ambient glow highlights.

---

## 5. Verification & Testing Plan
1. **Visual & Layout Verification**:
   - Test desktop viewport (>= 1280px), tablet (768px - 1023px), and mobile (375px - 767px).
   - Ensure all glass panels render with proper backdrop blur and specular border highlights.
2. **Interactive Audio & Playback Verification**:
   - Verify 30-second audio preview playback, play/pause toggle, equalizer animation, and volume controls.
   - Verify time range switches (4 Weeks, 6 Months, All Time) in Top Tracks and Artists.
3. **Demo vs Live Sync Verification**:
   - Verify seamless toggling between Demo Mock data and authenticated Spotify session.
