# Design System Spec: Material Design 3 Expressive

> **An expressive, dark-first tonal UI system blending organic surface layering, spring-physics shape morphing, high-contrast Spring Mint & Periwinkle chromatics, and crisp telemetry readouts, implemented in Svelte 5 + Tailwind CSS v4.**

---

## 1. Design Vision & Philosophy

**Material Design 3 Expressive** is built upon five foundational pillars:
1. **Tonal Surface Hierarchy:** Depth is communicated through stepped dark-moss tonal elevation (`#0c0f0d` -> `#111412` -> `#191d1a` -> `#1d211e` -> `#272c28` -> `#323733`) and muted `1px` `Outline Variant` (`rgba(64, 73, 66, 0.40)`) hairlines rather than heavy blur halos or harsh drop shadows.
2. **Organic Shape-Morphing & Radii:** Generous organic corner radii (`28px` hero cards, `20px` nested cards and selector tiles, `9999px` / `full` pills and badges) that morph dynamically between states (`20px` inactive -> `28px` active) using expressive spring physics.
3. **Expressive Chromatic Hierarchy:** High-legibility **Primary Spring Mint (`#6de09f`)**, **Secondary Periwinkle (`#b7c4ff`)**, **Tertiary Warm Coral (`#ffb599`)**, and calibrated data-visualization accents (**Marigold `#ffd97d`**, **Orchid `#f2a2e8`**, **Sky Cyan `#7ad4f0`**, **Soft Red-Coral `#ffb4ab`**).
4. **Expressive Editorial + Telemetry Typography:** Humanist sans-serif headings and prose (`Plus Jakarta Sans`) paired with tabular monospaced numeric telemetry (`JetBrains Mono` with `tabular-nums`).
5. **Strict No-Emoticons Policy:** Clean technical iconography powered exclusively by vector SVG icons (`lucide-svelte`).

---

## 2. Color Palette & Tonal Tokens

### 2.1 Dark Tonal Surface Ladder
| Token | Hex Value | Purpose |
| :--- | :--- | :--- |
| **Surface** | `#111412` | Primary application canvas and deep backdrop |
| **Container Lowest** | `#0c0f0d` | Recessed media frames, thumbnail wells, and deep inset backdrops |
| **Container Low** | `#191d1a` | Primary card containers, section headers, and inactive selector tiles |
| **Container** | `#1d211e` | Elevated inner panels, chart frames, and model sub-cards |
| **Container High** | `#272c28` | Interactive chips, metric pills, tooltips, and nested list rows |
| **Container Highest** | `#323733` | Progress tracks, active hover fills, and highest tonal elevation |
| **On-Surface** | `#e2e3df` | Primary headings, active titles, and primary numeric values |
| **On-Surface Variant** | `#c0c9c0` | Secondary prose, descriptions, and axis labels |
| **Outline** | `#8a938b` | Subtle metadata captions, neutral chart segments, and secondary borders |
| **Outline Variant** | `#404942` | Hairline structural dividers (`border-[#404942]/40`) |

### 2.2 Expressive Chromatic & Chart Palette
| Role / Accent Name | Hex Value | Tonal Container / On-Color | Semantic & Chart Usage |
| :--- | :--- | :--- | :--- |
| **Primary (Spring Mint)** | `#6de09f` | Container `#00522f` / On `#00391f`, `#8afdb9` | Active navigation, primary CTAs, completion loyalty, surging lifecycles, primary chart accent |
| **Secondary (Periwinkle)** | `#b7c4ff` | Container `#354479` / On `#1d2d61`, `#dce1ff` | Outlier discovery, desktop/evergreen clusters, genre anchors, secondary chart series |
| **Tertiary (Warm Coral)** | `#ffb599` | Container `#72351c` / On `#561f08`, `#ffdbce` | Time-travel capsules, mobile affinity, back-button events, deep-work sessions |
| **Expressive Marigold** | `#ffd97d` | — | Peak obsession milestones, paused/stopped states, circadian thresholds |
| **Expressive Orchid** | `#f2a2e8` | — | Nocturnal intensity, dormant legends, extended duration bins |
| **Expressive Sky Cyan** | `#7ad4f0` | — | Sonic diversity index, cosine galaxy constellations, micro-burst sessions |
| **Error (Soft Red-Coral)** | `#ffb4ab` | Container `#93000a` / On `#ffdad6` | Cold-turkey dropoffs, high skip-fatigue warnings, marathon burnout |
| **Outline Neutral** | `#8a938b` | — | Uncategorized playback reasons and baseline platform segments |

---

## 3. Typography, Shape & Motion Rules

### 3.1 Typography Scale (`Plus Jakarta Sans` + `JetBrains Mono`)
* **Display & Section Headings (`Plus Jakarta Sans`):** Bold, tight tracking (`font-bold tracking-tight`) for clear visual hierarchy across panels and model titles.
* **Body & Prose (`Plus Jakarta Sans`):** Clean `12px–14px` sans-serif copy (`text-xs` / `text-sm`, `leading-relaxed`) in `#e2e3df` and `#c0c9c0`—never force monospace on descriptive prose.
* **Telemetry & Numeric Readouts (`JetBrains Mono`):** `font-mono tabular-nums` reserved for stream counts, timestamps, percentages, half-life days, chart ticks, and model badges.

### 3.2 Organic Corner Radii & Shape-Morphing Chips
* **Hero & Section Panels:** `rounded-[28px]` (`28px`) with `bg-[#191d1a]` and `border border-[#404942]/40`.
* **Nested Cards & Sub-Containers:** `rounded-[24px]` (`24px`) for deep-dive hero blocks and SVG chart frames; `rounded-[20px]` (`20px`) for grid items and stat tiles.
* **Pills, Badges & Action Buttons:** `rounded-full` (`9999px`) across filters, export actions, and status badges.
* **Tactile Shape-Morphing Selector (`MLSelector.svelte`):**
  * **Inactive Card:** `rounded-[20px]` on `bg-[#191d1a]` (`#e2e3df` text) with `bg-[#272c28]` icon badge (`#6de09f` icon).
  * **Active Card:** Morphs to `rounded-[28px]` filled with `bg-[#00522f]` (`#8afdb9` text) and `bg-[#6de09f]` (`#00391f` icon) badge.

### 3.3 Spring Motion & Staggered Waves
* **Expressive Spring Curve:** `transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]` with `active:scale-[0.98]` tactile press feedback on interactive cards and chips.
* **Progressive Staggered Waves (`ProgressiveVaultAnalytics.svelte`):** `40ms - 120ms` inter-wave micro-delays across 3-chart concurrent batches (`WAVE_SIZE = 3`).

---

## 4. Layout & Staggered Waterfall Hierarchy

1. **Persistent Header (`Navbar.svelte` & `SectionDock.svelte`):** Tonal navigation dock with Spring Mint pill indicators (`/` Live Dashboard vs `/vault` Offline Vault).
2. **Hero Telemetry Band (`VaultDashboard.svelte`):** 4 high-contrast tonal stat capsules (*Total Streams*, *Hours*, *First Logged*, *Latest Play*).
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
