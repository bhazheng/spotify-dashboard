# Design System Spec: Material Design 3 Expressive

> **A dark-first Material Design 3 Expressive (M3E) visual system built in Svelte 5 + Tailwind CSS v4, featuring a 4-seed Dynamic Color Engine, `Roboto Flex` variable emphasized typography, organic morphing shapes, spring physics, and borderless tonal surface containment.**

---

## 1. Design Vision & Foundational Rules

**Material Design 3 Expressive** in Soundwave (`spotify-dashboard-svelte`) rests on six core architectural principles:

1. **Borderless Tonal Containment:** Depth and hierarchy are communicated through stepped dark tonal surface containers (`surface-container-lowest` -> `surface-container-low` -> `surface-container` -> `surface-container-high` -> `surface-container-highest`) and semantic tonal fills (`primary-container`, `secondary-container`, `tertiary-container`) rather than heavy drop shadows, glassmorphism blur halos, or `1px` structural card borders.
2. **Dark-Only 4-Seed Dynamic Color Engine:** The UI dynamically re-themes across four curated dark tonal seed schemes (`mint`, `plum`, `coral`, `indigo`) controlled via `data-seed` on `<html>` (`frontend-svelte/src/lib/stores/theme.svelte.ts` & `frontend-svelte/src/app.css`), updating all semantic color tokens and chart series (`--chart-1`..`--chart-6`) instantaneously.
3. **Emphasized Variable Typography (`Roboto Flex`):** Expressive variable font axes (`opsz`, `wdth`, `wght`) power an asymmetric editorial type scale (`.type-display-large` through `.type-label-medium`), paired with `tabular-nums` on telemetry numbers and `JetBrains Mono` reserved strictly for technical identifiers where appropriate.
4. **Expressive Shape Library & Spatial Spring Morphing:** Generous organic container radii (`20px`, `24px`, `28px`, `32px`, `full`) and 12 geometric/organic SVG mask polygons (`M3Shape`) morph smoothly across interactive states using M3 spatial spring curves (`--md-sys-motion-spring-spatial`: `cubic-bezier(0.34, 1.56, 0.64, 1)`).
5. **Android 16 / M3E Expressive Component Primitives:** Native primitives in `frontend-svelte/src/lib/components/ui/` implement morphing loading indicators (`M3LoadingIndicator`), connected button groups (`M3ButtonGroup`), split action menus (`M3SplitButton`), segmented expressive lists (`M3ListGroup` / `M3ListItem`), sinusoidal wavy progress (`M3WavyProgress`), pill search bars (`M3SearchBar`), and filter/assist chips (`M3Chip`).
6. **Strict No-Emoticons Policy:** All iconography uses crisp vector SVGs from `lucide-svelte` paired with `M3Shape` emblems.

---

## 2. Dark-Only 4-Seed Dynamic Color Engine

Themes are persisted in `localStorage` (`m3e_seed`), pre-hydrated in `frontend-svelte/src/app.html` to prevent FOUC, and applied via `[data-seed="..."]` in `frontend-svelte/src/app.css`.

### 2.1 Seed Palettes (`theme.svelte.ts` & `app.css`)

| Seed ID | Label | Primary (`--md-sys-color-primary`) | Primary Container (`--md-sys-color-primary-container`) | Surface Canvas (`--md-sys-color-surface`) |
| :--- | :--- | :--- | :--- | :--- |
| `mint` *(default)* | **Mint** | `#72e2a5` | `#00522f` (`on`: `#90ffc0`) | `#101512` |
| `plum` | **Plum** | `#d0bcff` | `#4f378b` (`on`: `#eaddff`) | `#141218` |
| `coral` | **Coral** | `#ffb59a` | `#7d2d0a` (`on`: `#ffdbce`) | `#181210` |
| `indigo` | **Indigo** | `#b5c4ff` | `#2f4590` (`on`: `#dce1ff`) | `#11131a` |

### 2.2 Semantic Surface & Chromatic Tokens

Components must **never** hardcode hex values. Always use semantic Tailwind v4 tokens mapped in `@theme inline` or CSS custom properties:

* **Surface Ladder:** `bg-surface`, `bg-surface-dim`, `bg-surface-bright`, `bg-surface-container-lowest`, `bg-surface-container-low`, `bg-surface-container`, `bg-surface-container-high`, `bg-surface-container-highest`
* **Typography & Outlines:** `text-on-surface`, `text-on-surface-variant`, `text-outline`, `border-outline-variant` (used sparingly for hairlines/dividers, never as default card chrome)
* **Color Roles:** `primary` / `on-primary` / `primary-container` / `on-primary-container`, `secondary` / `on-secondary` / `secondary-container` / `on-secondary-container`, `tertiary` / `on-tertiary` / `tertiary-container` / `on-tertiary-container`, `error` / `on-error` / `error-container` / `on-error-container`
* **Dynamic Chart Series:** `--chart-1` through `--chart-6` (`text-chart-1`, `bg-chart-1`, `var(--chart-1)`..`var(--chart-6)`), ensuring every SVG curve, flow ribbon, and star constellation re-themes live across all four seeds.

---

## 3. Typography, Shape & Spring Motion Tokens

### 3.1 `Roboto Flex` Emphasized Type Scale (`app.css`)

| Utility Class | Size / Line-Height | `font-variation-settings` | Usage |
| :--- | :--- | :--- | :--- |
| `.type-display-large` | `clamp(2.5rem, 4.5vw, 3.5625rem)` / `1.08` | `opsz 64, wdth 108, wght 750` | Hero studio & vault banners |
| `.type-display-medium` | `clamp(2rem, 3.4vw, 2.8125rem)` / `1.12` | `opsz 48, wdth 106, wght 730` | Featured showcase callouts |
| `.type-display-small` | `clamp(1.625rem, 2.5vw, 2.25rem)` / `1.16` | `opsz 36, wdth 104, wght 710` | Summary KPI hero numerals |
| `.type-headline-large` | `2rem` / `1.2` | `opsz 32, wdth 102, wght 690` | Page section headers |
| `.type-headline-medium` | `1.75rem` / `1.24` | `opsz 28, wdth 102, wght 670` | Hub titles (*"Behavioral Intelligence"*) |
| `.type-headline-small` | `1.5rem` / `1.28` | `opsz 24, wdth 100, wght 650` | Model & chart card titles |
| `.type-title-large` | `1.375rem` / `1.27` | `opsz 22, wdth 100, wght 640` | Prominent sub-panel headers |
| `.type-title-medium` | `1rem` / `1.4` | `opsz 16, wdth 100, wght 600` | Card & list item titles |
| `.type-body-large` | `1rem` / `1.5` | `opsz 16, wdth 100, wght 430` | Primary search & long-form copy |
| `.type-body-medium` | `0.875rem` / `1.45` | `opsz 14, wdth 100, wght 440` | Descriptions & secondary copy |
| `.type-label-large` | `0.875rem` / `1.25` | `opsz 14, wdth 102, wght 600` | Buttons, chips & section labels |
| `.type-label-medium` | `0.75rem` / `1.3` | `opsz 12, wdth 102, wght 620` | Badges, counters & axis metadata |

* **Numeric Rule:** Never apply `font-mono` to headings or prose. Use `.tabular-nums` directly on numbers, counts, percentages, and durations.

### 3.2 Motion & State Layer Tokens (`app.css`)

* `--md-sys-motion-spring-spatial-fast`: `cubic-bezier(0.38, 1.38, 0.54, 1)`
* `--md-sys-motion-spring-spatial`: `cubic-bezier(0.34, 1.56, 0.64, 1)` (shape morphs, button presses, card lifts)
* `--md-sys-motion-spring-effects`: `cubic-bezier(0.2, 0, 0, 1)` (color, opacity, background transitions)
* `.m3-state-layer`: Standardized CSS `::after` `currentColor` overlay (`0.08` hover, `0.10` focus-visible, `0.14` active).

---

## 4. M3 Expressive Primitive Library (`$lib/components/ui`)

* **`M3Card.svelte`:** Borderless tonal container (`variant`: `'filled' | 'elevated' | 'tonal-primary' | 'tonal-secondary' | 'tonal-tertiary' | 'outlined'`; `radius`: `'lg' (20px) | 'xl' (28px) | '2xl' (32px)`) with optional `interactive` hover lift and active radius compression (`active:rounded-[20px]`).
* **`M3Shape.svelte` & `m3-shapes.ts`:** 12 mathematically sampled smooth Catmull-Rom SVG shapes (`cookie4`, `cookie6`, `cookie7`, `cookie9`, `cookie12`, `softBurst`, `clover4`, `sunny`, `flower`, `squircle`, `pill`, `arch`), supporting both tonal vector emblem containers and `<clipPath clipPathUnits="objectBoundingBox">` image masks (used for user avatars and album art).
* **`M3LoadingIndicator.svelte`:** Frame-interpolated (`interpolateM3ShapePath`) morphing shape spinner cycling through `softBurst -> cookie9 -> clover4 -> cookie7 -> sunny -> flower -> cookie4` with optional pill/circle `contained` primary-container well (`sm` / `md` / `lg`) and `prefers-reduced-motion` support.
* **`M3ButtonGroup.svelte`:** Connected expressive button group (`gap-[2px]`) where outer edges are pill-capped (`rounded-l-full` / `rounded-r-full`), inner edges use tight `8px` corners, and the selected item morphs into a full pill (`rounded-full`) in `primary` or `secondary-container`.
* **`M3SplitButton.svelte`:** Connected primary action pill (`rounded-l-full rounded-r-[8px]`) paired with a morphing chevron menu trigger (`rounded-l-[8px] rounded-r-full` -> `rounded-full` when open) and floating action menu.
* **`M3ListGroup.svelte` & `M3ListItem.svelte`:** Android 16 / M3E segmented list stack (`gap-[3px]` tight or `gap-1.5` normal) where list items have `6px` inner corners, `24px` outer group corners (`first:rounded-t-[24px] last:rounded-b-[24px]`), and morph to `16px` (`rounded-[16px]`) on hover, focus, or active selection.
* **`M3WavyProgress.svelte`:** Responsive SVG sinusoidal progress track (`WAVELENGTH = 24`) with animated `.animate-m3-wave` phase slide on the active segment, flat `surface-container-highest` inactive track, and M3 end-stop indicator dot.
* **`M3Chip.svelte` & `M3SearchBar.svelte`:** Morphing filter/assist/suggestion chips (`rounded-xl` unselected -> `rounded-full bg-secondary-container` when selected with optional check icon) and `h-14 rounded-full` pill search input.

---

## 5. Adaptive Shell & Application Architecture

1. **Adaptive Navigation Shell (`Navbar.svelte` & `+layout.svelte`):**
   * **Desktop (`md+`):** Collapsible M3 Navigation Rail (`88px` collapsed / `232px` expanded via `--m3-rail-w`) housing the `softBurst` brand emblem, Expressive Primary FAB (`rounded-[20px]` -> `hover:rounded-[16px]`), pill-indicated destinations (`Live Studio` `/`, `Lifetime Vault` `/vault`), 4-seed Dynamic Palette Switcher, and `cookie9`-masked user avatar.
   * **Mobile (`< md`):** Compact sticky Top App Bar with inline seed swatches + fixed Bottom Navigation Bar (`72px` height) with pill indicators.
2. **Floating Media Toolbar (`NowPlayingBar.svelte`):** Centered floating pill (`rounded-full bg-surface-container-high`) aligned to `--m3-rail-w` on desktop, featuring `cookie7`-clipped album art, morphing play/pause button (`rounded-full` paused -> `rounded-[14px]` playing), and live `M3WavyProgress` playback scrub readout.
3. **Section Quick Jump Dock (`SectionDock.svelte`):** Right-edge `xl:` floating `rounded-[28px]` tonal rail with circular-to-squircle (`hover:rounded-[12px]`) quick-jump buttons.
4. **Lifetime Vault & Staggered Analytics (`VaultDashboard.svelte` & `ProgressiveVaultAnalytics.svelte`):** Sequential waterfall hydration (KPI summary -> 40ms -> Top Artists & Top Tracks -> 40ms -> 9 analytics charts in `WAVE_SIZE = 3` batches) with `ArtistDeepDiveDrawer`, `AlbumDeepDiveDrawer`, and `TrackDeepDiveDrawer`.
5. **Behavioral Intelligence Hub (`ml/*`):**
   * **Section Header (`BehavioralAiHub.svelte`):** Borderless editorial `.type-headline-medium` header with `softBurst` emblem, `M3Chip` model counter, and centered `M3LoadingIndicator size="lg" contained` loading state.
   * **9-Model Shape Selector (`MLSelector.svelte`):** Borderless `bg-surface-container rounded-[24px]` cards morphing into `rounded-[32px] bg-primary-container text-on-primary-container` on selection, each paired with a unique `M3Shape` emblem (`softBurst`, `cookie7`, `clover4`, `flower`, `sunny`, `cookie9`, `arch`, `squircle`, `pill`).
   * **9 Interactive ML Models:**
     1. `MusicalArchetypeProfiler.svelte` — `M3Card variant="tonal-primary"` archetype banner with `softBurst` emblem & expressive horizontal spectrum meters.
     2. `SoundCapsuleGenerator.svelte` — `M3ButtonGroup` era selector, `tonal-tertiary` summary card, and `M3ListGroup`/`M3ListItem` tracks with audio preview & playlist export.
     3. `AnomalyRediscovery.svelte` — `M3Chip` dormancy filters & `M3ListGroup`/`M3ListItem` forgotten gems.
     4. `ObsessionLifecycleRadar.svelte` — `M3ButtonGroup` phase filter & CSS-variable SVG half-life decay curve.
     5. `NextTrackRecommender.svelte` — `M3SearchBar` + `M3Chip` seed picker & `M3ListGroup`/`M3ListItem` transition probabilities with `M3WavyProgress`.
     6. `DeepSkipClassifier.svelte` — Tonal fatigue insight cards, CSS-variable SVG circadian fatigue curve, and `M3ButtonGroup` + `M3ListGroup` retention rankings.
     7. `GenreMigration.svelte` — CSS-variable SVG era-to-era flow ribbons & tonal era breakdown cards.
     8. `ContextClusterer.svelte` — 4 color-blocked tonal cluster tiles (`tonal-primary`, `tonal-secondary`, `tonal-tertiary`, `elevated`) with distinct `M3Shape` emblems, `M3ListGroup` representative artists, and CSS-variable 24-hour distribution chart.
     9. `TasteEvolutionGalaxy.svelte` — `M3Chip` era filters, live-themeable CSS-variable (`var(--chart-1)`..`var(--chart-6)`) SVG artist constellation map, and `M3ListGroup` anchor list.
