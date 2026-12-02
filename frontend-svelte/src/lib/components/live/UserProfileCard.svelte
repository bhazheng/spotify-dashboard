<script lang="ts">
  import { Crown, ExternalLink, MapPin, User, Users } from 'lucide-svelte';
  import { M3Card, M3Shape } from '$lib/components/ui';
  import type { SpotifyUserProfile } from '$lib/types';

  interface Props {
    user: SpotifyUserProfile | null;
  }

  let { user }: Props = $props();

  let displayName = $derived(user?.display_name || user?.name || 'Spotify Listener');
  let avatarUrl = $derived(user?.images?.[0]?.url || user?.image || '');
  let followers = $derived(user?.followers?.total || 0);
  let product = $derived(user?.product ? `${user.product.charAt(0).toUpperCase()}${user.product.slice(1)}` : 'Standard');
  let country = $derived(user?.country || 'Global');
  let profileUrl = $derived(user?.external_urls?.spotify || '#');
  let userId = $derived(user?.id || 'listener');
</script>

{#if user}
  <M3Card variant="tonal-primary" radius="2xl" padding="lg" class="h-full flex flex-col justify-between gap-6">
    <div class="flex items-start justify-between gap-4">
      <div class="flex items-center gap-4 sm:gap-5 min-w-0">
        <M3Shape
          shape="cookie9"
          size={84}
          src={avatarUrl || undefined}
          alt={displayName}
          tone="surface"
          class="shrink-0 shadow-md"
        >
          {#if !avatarUrl}
            <span class="type-headline-small font-bold">
              {displayName.slice(0, 2).toUpperCase()}
            </span>
          {/if}
        </M3Shape>

        <div class="min-w-0 space-y-1">
          <div class="flex items-center gap-2">
            <span class="type-label-medium uppercase tracking-wider text-on-primary-container/75">
              Connected Account
            </span>
          </div>
          <h2 class="type-headline-medium text-on-primary-container truncate">
            {displayName}
          </h2>
          <div class="flex items-center gap-1.5 text-on-primary-container/80 type-body-medium">
            <User class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">@{userId}</span>
          </div>
        </div>
      </div>

      <a
        href={profileUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Open Spotify Profile"
        title="Open Spotify Profile"
        class="m3-state-layer h-10 w-10 rounded-full bg-on-primary-container/10 text-on-primary-container flex items-center justify-center shrink-0 transition-transform duration-300 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105"
      >
        <ExternalLink class="h-4 w-4" />
      </a>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      <div class="inline-flex items-center gap-2 rounded-full bg-on-primary-container/12 text-on-primary-container px-3.5 py-1.5">
        <Users class="h-3.5 w-3.5 shrink-0" />
        <span class="font-mono tabular-nums text-xs font-bold">{followers.toLocaleString()}</span>
        <span class="type-label-medium">Followers</span>
      </div>

      <div class="inline-flex items-center gap-1.5 rounded-full bg-on-primary-container/12 text-on-primary-container px-3.5 py-1.5 type-label-medium">
        <Crown class="h-3.5 w-3.5 shrink-0" />
        <span>Spotify {product}</span>
      </div>

      <div class="inline-flex items-center gap-1.5 rounded-full bg-on-primary-container/12 text-on-primary-container px-3.5 py-1.5 type-label-medium">
        <MapPin class="h-3.5 w-3.5 shrink-0" />
        <span>{country}</span>
      </div>
    </div>
  </M3Card>
{/if}
