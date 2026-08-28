# Gruvbox Glass OS Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Spotify Analytics Dashboard into "Gruvbox Glass OS", an Apple Music / macOS Sonoma Liquid Acrylic glassmorphism interface fused with Gruvbox industrial high-precision telemetry.

**Architecture:** A pro audio workstation shell featuring a fixed left translucent acrylic sidebar (`SidebarNav`), ambient background aura lighting orbs, fluid glass workspace, and an integrated bottom acrylic playback bar (`NowPlayingBar`). High-precision audio telemetry modules (interactive SVG Taste Radar, BPM dials, live 30s audio preview audio engine) render within layered frosted glass cards.

**Tech Stack:** Next.js 16.3.1 (App Router), React 19.2.8, Tailwind CSS v4, Motion React (`motion/react`), Base UI (`@base-ui/react`), TanStack React Query v5, NextAuth v5 beta, Lucide React.

## Global Constraints
- Zero breaking changes to Spotify Web API data models and NextAuth PKCE authentication flow.
- Maintain seamless Demo Mode fallback for unauthenticated previewing.
- Preserve responsive breakpoints across mobile (375px+), tablet (768px+), and desktop (1024px+).
- Clean Next.js 16 and TypeScript builds with zero compiler or lint errors.

---

### Task 1: Design System & CSS Foundation
**Files:**
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: CSS utility classes `.liquid-glass-card`, `.liquid-glass-sidebar`, `.ambient-glow-orb`, `.gruvbox-specular`, `.radar-polygon`, refined Gruvbox oklch color tokens.

- [x] **Step 1: Update `src/app/globals.css` with Liquid Acrylic design tokens & utility classes**
- [x] **Step 2: Verify CSS builds cleanly via Next.js compiler**
- [x] **Step 3: Commit CSS changes to git**

---

### Task 2: Pro Sidebar & Navigation Component
**Files:**
- Create: `src/components/sidebar-nav.tsx`

**Interfaces:**
- Consumes: `useSession`, `signIn`, `signOut` from `next-auth/react`, `useCurrentUser` from `@/lib/api-hooks`, `MockUserProfile` from `@/lib/mock-data`.
- Produces: `<SidebarNav user={activeUser} isDemo={isDemo} onToggleDemo={toggleDemo} activeSection={section} onSelectSection={setSection} />`.

- [x] **Step 1: Create `src/components/sidebar-nav.tsx` with macOS Sonoma styled frosted glass pillar**
- [x] **Step 2: Add responsive mobile sheet drawer for small screens**
- [x] **Step 3: Commit sidebar component to git**

---

### Task 3: Layout Shell Integration & Ambient Aura Backdrop
**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/components/navbar.tsx`
- Modify: `src/components/section-dock.tsx`

**Interfaces:**
- Consumes: `<SidebarNav />`, `<NowPlayingBar />`, ambient backdrop blobs.
- Produces: Full workstation dashboard shell with smooth scrolling, section anchors, and dynamic lighting layer.

- [x] **Step 1: Refactor `src/app/page.tsx` to mount `SidebarNav` and ambient aura glow layers**
- [x] **Step 2: Update `src/components/navbar.tsx` as the mobile-optimized top bar with drawer trigger**
- [x] **Step 3: Update `src/components/section-dock.tsx` with glass pill dock styling**
- [x] **Step 4: Commit layout shell updates to git**

---

### Task 4: Audio Features Bento Grid & Interactive Taste Radar Redesign
**Files:**
- Modify: `src/components/audio-features-bento.tsx`

**Interfaces:**
- Consumes: `useAudioFeatures(isDemo)` from `@/lib/api-hooks`.
- Produces: Upgraded SVG Taste Radar polygon with glowing vertex beacons, live coordinate tooltips, BPM pulse gauge, and frosted telemetry metric cards.

- [x] **Step 1: Enhance `AudioTasteRadar` SVG with animated Gruvbox gradients, glowing vertex points, and hover tooltips**
- [x] **Step 2: Style Bento metric cards with liquid acrylic frosted borders and micro-progress gauges**
- [x] **Step 3: Commit `audio-features-bento.tsx` to git**

---

### Task 5: Top Tracks & Top Artists Workstation Upgrade
**Files:**
- Modify: `src/components/top-tracks.tsx`
- Modify: `src/components/top-artists.tsx`

**Interfaces:**
- Consumes: `useTopTracks`, `useTopArtists`, `useAudioPreview`.
- Produces: Tabbed telemetry cards with `motion/react` layoutId pill transitions, interactive 30s audio preview with animated frequency equalizers, and high-precision tabular layout.

- [x] **Step 1: Refactor `src/components/top-tracks.tsx` with animated glass time range switcher and audio preview equalizer**
- [x] **Step 2: Refactor `src/components/top-artists.tsx` with artist genre tags, popularity gauges, and glass table rows**
- [x] **Step 3: Commit Top Tracks and Top Artists updates to git**

---

### Task 6: Discovery, Recommendations, Playlists & Library Glass Refinement
**Files:**
- Modify: `src/components/recommendations-view.tsx`
- Modify: `src/components/spotify-search-box.tsx`
- Modify: `src/components/discover-section.tsx`
- Modify: `src/components/history-and-playlists.tsx`
- Modify: `src/components/library-and-saved.tsx`
- Modify: `src/components/genre-cloud.tsx`

**Interfaces:**
- Consumes: Spotify API hooks and mock data.
- Produces: Consistent frosted glass styling with hover row illumination, acoustic tuning sliders, and monospaced telemetry across all remaining dashboard views.

- [x] **Step 1: Update `recommendations-view.tsx` and `spotify-search-box.tsx` with liquid acrylic search pills and sliders**
- [x] **Step 2: Update `discover-section.tsx`, `history-and-playlists.tsx`, `library-and-saved.tsx`, and `genre-cloud.tsx` with matching glass cards and tabular layouts**
- [x] **Step 3: Commit feature components to git**

---

### Task 7: Now Playing Dock Polish & End-to-End Verification
**Files:**
- Modify: `src/components/now-playing-bar.tsx`

**Interfaces:**
- Consumes: `usePlaybackState`, `usePlaybackControls`, `useAudioPreview`.
- Produces: Bottom docked acrylic player with smooth second-by-second progress interpolation, equalizer animation, and responsive controls.

- [x] **Step 1: Polish `src/components/now-playing-bar.tsx` with refined liquid acrylic styling and specular edge highlight**
- [x] **Step 2: Run `npm run build` and `npm run lint` to verify zero errors**
- [x] **Step 3: Commit final updates to git**
