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
  class="min-h-screen bg-surface text-on-surface flex flex-col font-sans selection:bg-primary/25 selection:text-on-surface relative overflow-x-hidden"
>
  <Navbar />

  <main class="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 relative z-10">
    {@render children?.()}
  </main>

  <footer class="border-t border-outline-variant/40 py-7 mt-auto bg-surface-container-low relative z-10">
    <div class="max-w-7xl mx-auto px-4 text-center text-xs font-sans text-on-surface-variant space-y-2">
      <div class="flex items-center justify-center gap-1.5 flex-wrap">
        <span>Crafted &amp; Built by</span>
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
        Spotify Analytics Dashboard • Material 3 Expressive Audio OS
      </p>
    </div>
  </footer>

  <NowPlayingBar />
</div>
