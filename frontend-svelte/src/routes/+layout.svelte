<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../app.css';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Navbar, NowPlayingBar } from '$lib/components/shell';

  interface Props {
    children?: Snippet;
  }

  let { children }: Props = $props();

  $effect(() => {
    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
      return;
    }
    authStore.init();
  });
</script>

<div
  class="min-h-screen bg-[#282828] text-foreground flex flex-col font-sans selection:bg-primary/25 selection:text-foreground relative overflow-x-hidden terminal-grid-bg"
>
  <!-- Ambient Lighting Orbs -->
  <div class="ambient-glow-orb ambient-glow-amber w-[450px] h-[450px] -top-32 -left-32 opacity-20"></div>
  <div class="ambient-glow-orb ambient-glow-aqua w-[500px] h-[500px] top-1/3 -right-48 opacity-18"></div>
  <div class="ambient-glow-orb ambient-glow-green w-[400px] h-[400px] bottom-24 left-1/4 opacity-15"></div>

  <Navbar />

  <main class="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 relative z-10">
    {@render children?.()}
  </main>

  <footer class="border-t border-[rgba(168,153,132,0.18)] py-6 mt-auto bg-[#282828]/95 backdrop-blur-xl relative z-10">
    <div class="max-w-7xl mx-auto px-4 text-center text-xs font-mono text-muted-foreground space-y-2">
      <div class="flex items-center justify-center gap-2 flex-wrap">
        <span>Crafted &amp; Built by</span>
        <a
          href="https://github.com/bhazheng"
          target="_blank"
          rel="noreferrer"
          class="text-primary font-bold hover:underline inline-flex items-center gap-1 transition-colors"
        >
          Akbar Lucky Basuki (@bhazheng)
        </a>
      </div>
      <p class="text-[10px] text-muted-foreground/75">
        Spotify Analytics Dashboard • Liquid Acrylic Audio OS
      </p>
    </div>
  </footer>

  <NowPlayingBar />
</div>
