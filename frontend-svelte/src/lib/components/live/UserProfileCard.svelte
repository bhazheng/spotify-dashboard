<script lang="ts">
  import { CreditCard, ExternalLink, Mail, MapPin, User, Users } from 'lucide-svelte';
  import { Badge, GlassCard } from '$lib/components/ui';
  import type { SpotifyUserProfile } from '$lib/types';

  interface Props {
    user: SpotifyUserProfile | null;
  }

  let { user }: Props = $props();

  let displayName = $derived(user?.display_name || user?.name || 'Spotify User');
  let avatarUrl = $derived(user?.images?.[0]?.url || user?.image || '');
  let followers = $derived(user?.followers?.total || 0);
  let product = $derived(user?.product || 'unknown');
  let country = $derived(user?.country || 'Unknown');
  let profileUrl = $derived(user?.external_urls?.spotify || '#');
  let email = $derived(user?.email || null);
  let userId = $derived(user?.id || 'unknown');
</script>

{#if user}
  <GlassCard padding="lg">
    <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
      <div class="flex items-center gap-4 sm:gap-6 w-full md:w-auto">
        <!-- Avatar Section -->
        <div class="relative shrink-0">
          <div
            class="h-16 w-16 sm:h-20 sm:w-20 border-2 border-outline-variant/60 shadow-md rounded-[22px] overflow-hidden bg-surface-container-high flex items-center justify-center"
          >
            {#if avatarUrl}
              <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
            {:else}
              <span class="font-heading text-xl sm:text-2xl font-bold text-on-surface-variant">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            {/if}
          </div>
          {#if product === 'premium'}
            <div
              class="absolute -bottom-2 -right-2 bg-primary text-on-primary text-[9px] font-bold font-sans px-2 py-0.5 rounded-full shadow-md border border-surface"
            >
              PRO
            </div>
          {/if}
        </div>

        <!-- User Details -->
        <div class="space-y-1.5 min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <h2 class="text-xl sm:text-2xl font-extrabold font-heading tracking-[-0.025em] text-on-surface truncate">
              {displayName}
            </h2>
            <a
              href={profileUrl}
              target="_blank"
              rel="noreferrer"
              class="text-on-surface-variant hover:text-primary transition-colors shrink-0 p-1 rounded-full hover:bg-surface-container-high"
              title="Open Spotify Profile"
            >
              <ExternalLink class="h-4 w-4" />
            </a>
          </div>

          <div class="flex flex-wrap items-center gap-3 text-xs font-sans text-on-surface-variant">
            <div class="flex items-center gap-1.5">
              <User class="h-3.5 w-3.5 text-secondary" />
              <span class="truncate font-mono text-[11px]">id: {userId}</span>
            </div>
            {#if email}
              <div class="hidden sm:flex items-center gap-1.5">
                <Mail class="h-3.5 w-3.5 text-tertiary" />
                <span class="truncate">{email}</span>
              </div>
            {/if}
          </div>
        </div>
      </div>

      <!-- Stats & Tags Section -->
      <div
        class="flex flex-wrap md:flex-col items-center md:items-end gap-2.5 w-full md:w-auto bg-surface-container-high/60 md:bg-transparent p-3.5 md:p-0 rounded-2xl md:rounded-none border border-outline-variant/30 md:border-none"
      >
        <div class="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high rounded-full border border-outline-variant/40">
          <Users class="h-3.5 w-3.5 text-primary" />
          <span class="text-xs font-mono tabular-nums font-bold text-on-surface">
            {followers.toLocaleString()}
          </span>
          <span class="text-[10px] font-sans font-semibold text-on-surface-variant uppercase tracking-wide">
            Followers
          </span>
        </div>

        <div class="flex items-center gap-2">
          <Badge variant="primary" class="text-[9px] px-2.5 py-1">
            <CreditCard class="h-3 w-3" />
            {product.toUpperCase()}
          </Badge>
          <Badge variant="secondary" class="text-[9px] px-2.5 py-1">
            <MapPin class="h-3 w-3" />
            {country}
          </Badge>
        </div>
      </div>
    </div>
  </GlassCard>
{/if}
