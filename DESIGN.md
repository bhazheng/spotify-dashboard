# Design System Spec: Gruvbox Glass OS

> **A precision pro-audio visual design system blending Apple Music / macOS Liquid Acrylic Glassmorphism with Gruvbox Industrial High-Contrast Telemetry.**

---

## 1. Design Vision & Philosophy

**Gruvbox Glass OS** merges two distinct aesthetics:
1. **Liquid Acrylic Depth:** High-diffusion frosted surfaces (`backdrop-blur-2xl`), specular top-edge lighting, dynamic glow backdrops, and floating z-index card hierarchies.
2. **Industrial Telemetry & Solid Accents:** High-contrast solid-filled pills, monospaced data readouts, and warm Gruvbox chromatic accents.

---

## 2. Color Palette & Chromatic Tokens

### 2.1 Base Canvas & Surfaces
| Token | Hex Value | Purpose |
| :--- | :--- | :--- |
| **Canvas Background** | `#1d2021` | Deep obsidian base surface |
| **Glass Panel (Liquid)** | `rgba(40, 40, 40, 0.75)` | Frosted acrylic container with `backdrop-filter: blur(24px)` |
| **Glass Inset Surface** | `rgba(0, 0, 0, 0.35)` | Inner sub-panels, tables, and metric receptacles |
| **Specular Border** | `rgba(255, 255, 255, 0.10)`| Subtle 1px crisp card border |
| **Inner Bevel Highlight**| `inset 0 1px 0 0 rgba(255, 255, 255, 0.12)` | Top specular reflection simulating optical glass |

### 2.2 Gruvbox Chromatic Accents (Solid & Glowing)
| Accent Name | Hex Value | Semantic Usage |
| :--- | :--- | :--- |
| **Gruvbox Primary (Gold)** | `#fabd2f` | Active toggles, primary badges, navigation highlight, key metrics |
| **Gruvbox Secondary (Aqua)**| `#8ec07c` | Genre anchors, discovery rate, diversity indicators |
| **Gruvbox Accent (Orange)** | `#fe8019` | Peak velocity, vinyl records, streak milestones |
| **Gruvbox Lime (Green)** | `#b8bb26` | Live sync, high retention songs, surging track indicators |
| **Gruvbox Rose (Red)** | `#fb4934` | Cold Turkey dropoffs, high fatigue warnings, critical metrics |
| **Gruvbox Purple** | `#d3869b` | Subgenre spectrum, acoustic harmonics |
| **Gruvbox Blue** | `#83a598` | Evergreen anthems, background workers |

---

## 3. Component Design Rules

### 3.1 Solid Filled Pills & Badges (Standardized Spec)
Every interactive pill, mode toggle, and status badge follows the **Solid Filled Rule**:
* **Active Pill State:**
  ```css
  background-color: var(--primary); /* #fabd2f */
  color: var(--primary-foreground); /* #000000 */
  font-weight: 700;
  border: 1px solid var(--primary);
  box-shadow: 0 1px 2px 0 rgba(250, 189, 47, 0.25);
  ```
* **Inactive Pill State:**
  ```css
  background-color: rgba(255, 255, 255, 0.05);
  color: var(--muted-foreground);
  border: 1px solid rgba(255, 255, 255, 0.10);
  ```

### 3.2 Motion & Animation Tokens
* **Physics Spring (Modals & Drawers):** `type: "spring", damping: 25, stiffness: 300`
* **Progressive Cascading Interval:** `140ms - 200ms` staggered interval between consecutive analytics cards.
* **Hover Scale Acceleration:** `scale: 1.02` with `duration: 0.2s, ease: [0.16, 1, 0.3, 1]`.

---

## 4. Layout & Staggered Waterfall Hierarchy

1. **Persistent Header:** Frosted navigation bar with solid-filled route indicators (`Live Dashboard` vs `Offline Vault`).
2. **Hero Telemetry Band:** 4 high-contrast aggregate stat capsules (*Total Streams*, *Hours*, *First Logged*, *Latest Play*).
3. **Data Grid Tier:** Side-by-side Top Artists and Top Tracks tables with on-scroll infinite virtualization (`+50 items` per scroll).
4. **Visual Analytics Suite:** Sequential staggered waterfall rendering from Top Albums Vinyl Gallery -> Top Genres Spectrum -> Monthly Velocity Barometer -> Calendar Heatmap -> Deep Metrics Grid.
5. **Behavioral AI Hub:** Expandable Machine Learning intelligence grid featuring 8 multi-dimensional behavioral models.
