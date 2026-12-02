<script lang="ts">
  import {
    Activity,
    Compass,
    Database,
    Disc3,
    Heart,
    ListMusic,
    Search,
    Sparkles
  } from 'lucide-svelte';

  const SECTIONS = [
    { id: 'section-telemetry', label: 'Taste & Popularity', icon: Activity },
    { id: 'section-search', label: 'Catalog Search', icon: Search },
    { id: 'section-recommendations', label: 'Smart Discovery', icon: Compass },
    { id: 'section-top-items', label: 'Top Tracks & Artists', icon: Disc3 },
    { id: 'section-genres', label: 'Sound Spectrum', icon: Sparkles },
    { id: 'section-library', label: 'Library & Saved', icon: Heart },
    { id: 'section-playlists', label: 'Playlists & History', icon: ListMusic }
  ];

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
</script>

<aside
  aria-label="Section quick jump dock"
  class="fixed right-3 lg:right-4 top-1/2 -translate-y-1/2 z-30 hidden xl:flex flex-col gap-1.5 p-2 rounded-[28px] bg-surface-container-high shadow-xl"
>
  {#each SECTIONS as sec (sec.id)}
    {@const Icon = sec.icon}
    <button
      type="button"
      title={sec.label}
      aria-label={sec.label}
      onclick={() => scrollToSection(sec.id)}
      class="m3-state-layer h-9 w-9 rounded-full hover:rounded-[12px] flex items-center justify-center text-on-surface-variant hover:text-on-primary-container hover:bg-primary-container transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105 active:scale-95 cursor-pointer"
    >
      <Icon class="h-4 w-4" />
    </button>
  {/each}

  <div class="h-px bg-outline-variant/40 w-5 mx-auto my-1"></div>

  <a
    href="/vault"
    title="Lifetime Vault"
    aria-label="Lifetime Vault"
    class="m3-state-layer h-9 w-9 rounded-full hover:rounded-[12px] flex items-center justify-center text-on-surface-variant hover:text-on-secondary-container hover:bg-secondary-container transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105 active:scale-95"
  >
    <Database class="h-4 w-4" />
  </a>
</aside>
