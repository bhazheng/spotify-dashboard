# Design System Spec: Gruvbox Flat Glass OS

> **A precision pro-audio visual design system blending Flat Frosted Acrylic Translucency with Gruvbox Industrial High-Contrast Telemetry.**

---

## 1. Design Vision & Philosophy

**Gruvbox Flat Glass OS** is built upon five foundational pillars:
1. **Flat Glass Translucency:** Subtle frosted surfaces with uniform diffusion (`backdrop-blur-md` to `backdrop-blur-lg`), clean 1px hairline borders, and zero heavy neon glow halos.
2. **Industrial Telemetry & Solid Accents:** High-contrast solid-filled pills (`#fabd2f` active with `#282828` text), monospaced data readouts (`ui-monospace`, `Fira Code`), and warm Gruvbox chromatic accents.
3. **Structured Surface Geometry:** Flat bento grid structures with unified corner radii (`rounded-xl` / `rounded-2xl`), eliminating heavy drop shadows or glossy skeuomorphic bevels.
4. **Strict No-Emoticons Policy:** Clean technical iconography powered exclusively by vector SVG icons (Lucide).
5. **Hardware-Accelerated 60 FPS Micro-Motion:** Physics-based spring animations (`motion/react`) with progressive staggered waterfall intervals.

---

## 2. Color Palette & Chromatic Tokens

### 2.1 Base Canvas & Flat Glass Surfaces
| Token | Hex / RGBA Value | Purpose |
| :--- | :--- | :--- |
| **Canvas Background** | `#1d2021` / `#282828` | Deep obsidian & dark slate base canvas |
| **Flat Glass Card** | `rgba(40, 40, 40, 0.65)` | Frosted flat acrylic surface with `backdrop-filter: blur(16px)` |
| **Flat Glass Inset** | `rgba(0, 0, 0, 0.25)` | Inner sub-panels, tables, and metric receptacles |
| **Hairline Border** | `rgba(235, 219, 178, 0.08)` | Crisp 1px muted specular border |
| **Subtle Card Shadow** | `0 4px 16px rgba(0, 0, 0, 0.25)` | Clean, non-distracting physical depth |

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
* **Surface Architecture:**
  ```css
  background: rgba(40, 40, 40, 0.65);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  border: 1px solid rgba(235, 219, 178, 0.08);
  box-shadow: 0 4px 16px -2px rgba(0, 0, 0, 0.25);
  border-radius: 1rem; /* 16px */
  ```
* **No Heavy Colored Shadows:** Large cards, panels, and modal containers must NEVER use pill-like colored drop-shadows or bulbous neon halos.
* **Card Hover State:** Smooth border highlight (`border-white/20`) and subtle scale (`scale-[1.005]`) without colored halo blooms.

### 3.2 Solid Filled Pills & Badges (Standardized Spec)
Every interactive pill, mode toggle, and status badge follows the **Solid Filled Rule**:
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
* **Physics Spring (Modals & Drawers):** `type: "spring", damping: 25, stiffness: 300`
* **Progressive Cascading Interval:** `140ms - 200ms` staggered interval between consecutive analytics cards.
* **Hover Micro-Transition:** `duration: 0.2s, ease: [0.16, 1, 0.3, 1]`.

---

## 4. Layout & Staggered Waterfall Hierarchy

1. **Persistent Header:** Frosted navigation bar with solid-filled route indicators (`Live Dashboard` vs `Offline Vault`).
2. **Hero Telemetry Band:** 4 high-contrast aggregate stat capsules (*Total Streams*, *Hours*, *First Logged*, *Latest Play*).
3. **Data Grid Tier:** Side-by-side Top Artists and Top Tracks tables with on-scroll infinite virtualization.
4. **Visual Analytics Suite:** Sequential staggered waterfall rendering:
   - **Top Albums Vinyl Gallery:** Vinyl artwork cards with turntable-inspired hover spins.
   - **Top Genres Spectrum:** Micro-genre proportional heat distribution.
   - **Monthly Velocity Barometer:** Historical velocity bars with monthly trendlines.
   - **Calendar Streak Heatmap:** GitHub-style chronological activity matrices.
   - **Circular Golden Hour Clock:** 24-hour radial listening habits visualizer.
   - **Discovery vs Comfort Zone:** Discovery ratio progress bar.
   - **Listening Session Analyzer:** Session depth histograms.
   - **Behavioral Breakdown:** Skip rates & platform distribution.
5. **Behavioral AI Hub:** Expandable Machine Learning intelligence grid featuring 9 multi-dimensional models:
   1. Musical Personality & MBTI Profiler
   2. Time-Travel Sound Capsule Generator
   3. Anomaly Rediscovery Engine
   4. Obsession Lifecycle & Burnout Predictor
   5. Markov Chain Next-Track Recommender
   6. Deep Skip & Fatigue Classifier
   7. Musical DNA & Genre Migration Flow
   8. Context Lifestyle Clusterer ($k=4$)
   9. Taste Evolution Galaxy
6. **Deep Dive Drawer Modals:** Slide-over inspection drawers with multi-tab analytics for Artists, Albums, and Tracks.

