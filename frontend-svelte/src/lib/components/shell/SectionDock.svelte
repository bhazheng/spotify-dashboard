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
    { id: 'section-telemetry', label: 'Live Telemetry Studio', icon: Activity },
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
  class="fixed right-2 sm:right-4 top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col gap-2 p-2 rounded-2xl border border-white/10 bg-[#1e1e1e]/80 backdrop-blur-2xl shadow-2xl ring-1 ring-white/5"
>
  {#each SECTIONS as sec (sec.id)}
    {@const Icon = sec.icon}
    <button
      type="button"
      title={sec.label}
      aria-label={sec.label}
      onclick={() => scrollToSection(sec.id)}
      class="h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-white/10 transition-all hover:scale-110 active:scale-95 cursor-pointer"
    >
      <Icon class="h-4 w-4" />
    </button>
  {/each}

  <div class="h-px bg-white/10 w-6 mx-auto my-1"></div>

  <a
    href="/vault"
    title="Offline Data Vault"
    aria-label="Offline Data Vault"
    class="h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all hover:scale-110 active:scale-95"
  >
    <Database class="h-4 w-4" />
  </a>
</aside>
