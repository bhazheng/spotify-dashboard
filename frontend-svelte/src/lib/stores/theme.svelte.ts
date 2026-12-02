export type SeedPaletteId = 'mint' | 'plum' | 'coral' | 'indigo';

export interface SeedPreset {
  id: SeedPaletteId;
  label: string;
  swatch: string;
  containerSwatch: string;
  surfaceColor: string;
}

export const SEED_PRESETS: SeedPreset[] = [
  {
    id: 'mint',
    label: 'Mint',
    swatch: '#72e2a5',
    containerSwatch: '#00522f',
    surfaceColor: '#101512'
  },
  {
    id: 'plum',
    label: 'Plum',
    swatch: '#d0bcff',
    containerSwatch: '#4f378b',
    surfaceColor: '#141218'
  },
  {
    id: 'coral',
    label: 'Coral',
    swatch: '#ffb59a',
    containerSwatch: '#7d2d0a',
    surfaceColor: '#181210'
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: '#b5c4ff',
    containerSwatch: '#2f4590',
    surfaceColor: '#11131a'
  }
];

const VALID_SEEDS = new Set<SeedPaletteId>(['mint', 'plum', 'coral', 'indigo']);
const STORAGE_KEY = 'm3e_seed';

function isValidSeed(value: string | null): value is SeedPaletteId {
  return value !== null && VALID_SEEDS.has(value as SeedPaletteId);
}

class ThemeStore {
  seed = $state<SeedPaletteId>('mint');
  private initialized = false;

  init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    let resolved: SeedPaletteId = 'mint';
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isValidSeed(stored)) {
        resolved = stored;
      } else {
        const attr = document.documentElement.dataset.seed ?? null;
        if (isValidSeed(attr)) {
          resolved = attr;
        }
      }
    } catch {
      resolved = 'mint';
    }

    this.applySeed(resolved);
  }

  setSeed(next: SeedPaletteId): void {
    if (!VALID_SEEDS.has(next)) return;
    this.applySeed(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    }
  }

  private applySeed(next: SeedPaletteId): void {
    this.seed = next;
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.seed = next;
    const preset = SEED_PRESETS.find((item) => item.id === next);
    if (preset) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', preset.surfaceColor);
      }
    }
  }
}

export const themeStore = new ThemeStore();
