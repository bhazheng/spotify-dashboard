# DESIGN.md: Spotify Dashboard

## 1. Aesthetic Direction
- **Theme Name:** Gruvbox
- **Primary Vibe:** Warm, retro, terminal-inspired, but clean enough for modern data visualization.
- **Color Palette:**
  - **Background (Dark Mode):** Deep warm brownish-grey (bg0).
  - **Foreground (Dark Mode):** Soft off-white with warm undertones (fg0).
  - **Accents:** Gruvbox Green (primary), Gruvbox Orange (accents), Gruvbox Blue (secondary information).
  - **Charts:** Chart colors are mapped directly to the distinct Gruvbox accent colors (Green, Blue, Orange, Red, Yellow) for high contrast and aesthetic consistency.

## 2. Layout & Typography
- **Typography:**
  - Keep Next.js default `geist-sans` for main readable text.
  - Keep Next.js default `geist-mono` for data points, numbers, and technical information to lean into the terminal aesthetic.
- **Layout Structure:**
  - Responsive Grid system.
  - Cards for distinct data groupings (Top Tracks, Top Artists, Audio Features).
  - Generous padding (`p-6` or `p-8` on cards) to keep the dense data readable.

## 3. UI Components (shadcn/ui)
- **Buttons:** Rounded edges (`radius: 0.625rem`), distinct hover states using opacity or slightly lighter Gruvbox shades.
- **Cards:** Subtle borders (`border-border`), no heavy drop shadows to keep the design flat and modern.
- **Charts:** Built using Recharts via shadcn, utilizing the defined CSS variables (`--chart-1` through `--chart-5`).
- **Avatars:** Circular, used for user profile and artist images.

## 4. Dark Mode Strategy
The application will default to Dark Mode to fit the Gruvbox aesthetic best and align with Spotify's native dark theme, but standard Light Mode variables are configured as fallbacks.