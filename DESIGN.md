# Design System Spec: Gruvbox Flat Glass OS

> **A precision pro-audio visual design system blending Flat Frosted Acrylic Translucency with Gruvbox Industrial High-Contrast Telemetry, implemented in Svelte 5 + Tailwind CSS v4.**

---

## 1. Design Vision & Philosophy

**Gruvbox Flat Glass OS** is built upon five foundational pillars:
1. **Flat Glass Translucency:** Subtle frosted surfaces with uniform diffusion (`backdrop-blur-md` to `backdrop-blur-lg` / `backdrop-filter: blur(16px) saturate(140%)`), clean 1px hairline borders, and zero heavy neon glow halos.
2. **Industrial Telemetry & Solid Accents:** High-contrast solid-filled pills (`#fabd2f` active with `#282828` text), monospaced data readouts (`ui-monospace`, `Fira Code`), and warm Gruvbox chromatic accents.
3. **Structured Surface Geometry:** Flat bento grid structures with unified corner radii (`rounded-xl` / `rounded-2xl`), eliminating heavy drop shadows or glossy skeuomorphic bevels.
4. **Strict No-Emoticons Policy:** Clean technical iconography powered exclusively by vector SVG icons (`lucide-svelte`).
5. **Hardware-Accelerated 60 FPS Micro-Motion:** Native Svelte 5 transitions and GPU-composited CSS cubic-bezier micro-transitions with progressive staggered wave intervals.

---

## 2. Color Palette & Chromatic Tokens

### 2.1 Base Canvas & Flat Glass Surfaces
| Token | Hex / RGBA Value | Purpose |
| :--- | :--- | :--- |
| **Canvas Background** | `#1d2021` / `#282828` | Deep obsidian & dark slate base canvas |
| **Flat Glass Card** | `rgba(40, 40, 40, 0.65)` | Frosted flat acrylic surface with `backdrop-filter: blur(16px) saturate(140%)` |
| **Flat Glass Inset** | `rgba(0, 0, 0, 0.25)` | Inner sub-panels, tables, and metric receptacles |
| **Hairline Border** | `rgba(235, 219, 178, 0.08)` | Crisp 1px muted specular border |
| **Subtle Card Shadow** | `0 4px 16px -2px rgba(0, 0, 0, 0.25)` | Clean, non-distracting physical depth |

### 2.2 Gruvbox Chromatic Accents (Solid & Flat)
| Accent Name | Hex Value | Semantic Usage |
| :--- | :--- | :--- |
| **Gruvbox Primary (Gold)** | `#fabd2f` | Active toggles, primary badges, navigation highlight, key metrics |
| **Gruvbox Secondary (Aqua)**| `#8ec07c` | Genre anchors, discovery rate, diversity indicators |
| **Gruvbox Accent (Orange)** | `#fe8019` | Peak velocity, vinyl records, streak milestones |
| **Gruvbox Lime (Green)** | `#b8bb26` | Live sync, high retention songs, completion rate |
| **Gruvbox Rose (Red)** | `#fb4934` | Cold Turkey dropoffs, high fatigue warnings, critical metrics |
| **Gruvbox Purple** | `#d3869b` | Subgenre spectrum, acoustic harmonics |
| **Gruvbox Blue** | `#83a598` | Evergreen anthems, background workers |

---

## 3. Component Design Rules

### 3.1 Flat Glass Card Containers
* **Surface Architecture (`frontend-svelte/src/app.css` & `GlassCard.svelte`):**
  ```css
  background: rgba(40, 40, 40, 0.65);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  border: 1px solid rgba(235, 219, 178, 0.08);
  box-shadow: 0 4px 16px -2px rgba(0, 0, 0, 0.25);
  border-radius: 1rem; /* 16px */
  ```
* **No Heavy Colored Shadows:** Large cards, panels, and modal containers must NEVER use pill-like colored drop-shadows or bulbous neon halos.
* **Card Hover State (`.liquid-glass-card-hover`):** Smooth border highlight (`rgba(255, 255, 255, 0.2)`) and subtle scale (`scale(1.005)`) without colored halo blooms.

### 3.2 Solid Filled Pills & Badges (Standardized Spec)
Every interactive pill, mode toggle, and status badge (`Pill.svelte`, `Badge.svelte`, `Tabs.svelte`) follows the **Solid Filled Rule**:
* **Active Pill State:**
  ```css
  background-color: var(--primary); /* #fabd2f */
  color: var(--primary-foreground); /* #282828 */
  font-weight: 700;
  border: 1px solid var(--primary);
  ```
* **Inactive Pill State:**
  ```css
  background-color: rgba(255, 255, 255, 0.05);
  color: var(--muted-foreground);
  border: 1px solid rgba(255, 255, 255, 0.08);
  ```

### 3.3 Motion & Animation Tokens
* **Drawers & Overlays (`Drawer.svelte`):** Native Svelte 5 transitions and CSS backdrop opacity/transform easing (`backdrop-blur-sm transition-opacity`).
* **Progressive Staggered Waves (`ProgressiveVaultAnalytics.svelte`):** `40ms - 120ms` inter-wave micro-delays across 3-chart concurrent batches (default `staggerDelayMs = 160` yielding `80ms` between waves).
* **Hover & Interactive Micro-Transitions:** `transition: border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)` and `active:scale-95` / `active:scale-75` tactile button feedback.

---

## 4. Layout & Staggered Waterfall Hierarchy

1. **Persistent Header (`Navbar.svelte` & `SectionDock.svelte`):** Frosted navigation bar with solid-filled route indicators (`/` Live Dashboard vs `/vault` Offline Vault).
2. **Hero Telemetry Band (`VaultDashboard.svelte`):** 4 high-contrast aggregate stat capsules (*Total Streams*, *Hours*, *First Logged*, *Latest Play*).
3. **Data Grid Tier (`TopArtistsGrid.svelte` & `TopTracksGrid.svelte`):** Side-by-side Top Artists and Top Tracks grids with infinite/paginated browsing and instant audio preview playback.
4. **Visual Analytics Suite (`ProgressiveVaultAnalytics.svelte`):** Sequential 3-way staggered wave rendering:
   - **Top Albums Vinyl Gallery (`TopAlbumsGallery.svelte`):** Vinyl artwork cards with turntable-inspired hover spins.
   - **Top Genres Spectrum (`TopGenresSpectrum.svelte`):** Micro-genre proportional heat distribution.
   - **Monthly Velocity Barometer (`MonthlyVelocityBarometer.svelte`):** Historical velocity bars with monthly trendlines.
   - **Calendar Streak Heatmap (`CalendarStreakHeatmap.svelte`):** Chronological daily activity matrix.
   - **Discovery vs Comfort Zone (`DiscoveryVsComfortZone.svelte`):** Discovery ratio timeline.
   - **Track Duration Spectrum (`TrackDurationSpectrum.svelte`):** Duration distribution histogram.
   - **Listening Session Analyzer (`ListeningSessionAnalyzer.svelte`):** Session depth histograms and marathon records.
   - **Circular Golden Hour Clock (`CircularGoldenHourClock.svelte`):** 24-hour radial listening habits visualizer.
   - **Behavioral Breakdown (`ListeningBehaviorBreakdown.svelte`):** Skip rates & platform distribution.
5. **Behavioral AI Hub (`BehavioralAiHub.svelte`):** Expandable Machine Learning intelligence grid powered by `spotify-vault-compute` featuring 9 multi-dimensional models:
   1. Musical Personality & MBTI Profiler (`personality`)
   2. Time-Travel Sound Capsule Generator (`capsule`)
   3. Anomaly Rediscovery Engine (`anomaly`)
   4. Obsession Lifecycle & Burnout Predictor (`obsession`)
   5. Markov Chain Next-Track Recommender (`markov`)
   6. Deep Skip & Fatigue Classifier (`skip`)
   7. Musical DNA & Genre Migration Flow (`migration`)
   8. Context Lifestyle Clusterer (`kmeans`, $k=4$)
   9. Taste Evolution Galaxy (`taste`)
6. **Deep Dive Drawer Modals:** Slide-over inspection drawers (`ArtistDeepDiveDrawer.svelte`, `AlbumDeepDiveDrawer.svelte`, `TrackDeepDiveDrawer.svelte`) with multi-tab analytics.
