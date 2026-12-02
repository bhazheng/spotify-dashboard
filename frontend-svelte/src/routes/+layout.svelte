<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../app.css';
  import { authStore } from '$lib/stores/auth.svelte';
  import { themeStore } from '$lib/stores/theme.svelte';
  import { Navbar, NowPlayingBar } from '$lib/components/shell';

  interface Props {
    children?: Snippet;
  }

  let { children }: Props = $props();
  let railExpanded = $state(false);

  $effect(() => {
    themeStore.init();

    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
      return;
    }
    authStore.init();
  });
</script>

<div
  style:--m3-rail-w={railExpanded ? '232px' : '88px'}
  class="min-h-screen bg-surface text-on-surface flex flex-col md:flex-row font-sans selection:bg-primary/25 selection:text-on-surface relative overflow-x-clip"
>
  <Navbar bind:expanded={railExpanded} />

  <div class="flex-1 min-w-0 flex flex-col">
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 relative z-10">
      {@render children?.()}
    </main>

    <footer class="py-7 pb-24 md:pb-16 mt-auto bg-surface-container-low/60 border-t border-outline-variant/25 relative z-10">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-sans text-on-surface-variant">
        <div class="flex items-center gap-1.5 flex-wrap justify-center">
          <span>Crafted by</span>
          <a
            href="https://github.com/bhazheng"
            target="_blank"
            rel="noreferrer"
            class="text-primary font-semibold hover:underline inline-flex items-center gap-1 transition-colors"
          >
            Akbar Lucky Basuki (@bhazheng)
          </a>
        </div>
        <p class="text-[11px] text-on-surface-variant/80">
          Soundwave • Spotify Studio &amp; Lifetime Audio Vault
        </p>
      </div>
    </footer>
  </div>

  <NowPlayingBar />
</div>
