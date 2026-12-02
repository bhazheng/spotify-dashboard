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
  <GlassCard padding="lg" class="border border-white/10">
    <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
      <div class="flex items-center gap-4 sm:gap-6 w-full md:w-auto">
        <!-- Avatar Section -->
        <div class="relative shrink-0">
          <div
            class="h-16 w-16 sm:h-20 sm:w-20 border-2 border-white/10 shadow-xl rounded-xl sm:rounded-2xl overflow-hidden bg-muted flex items-center justify-center"
          >
            {#if avatarUrl}
              <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
            {:else}
              <span class="font-mono text-xl sm:text-2xl font-bold text-muted-foreground">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            {/if}
          </div>
          {#if product === 'premium'}
            <div
              class="absolute -bottom-2 -right-2 bg-primary text-primary-foreground text-[9px] font-bold font-mono px-1.5 py-0.5 rounded shadow-lg border border-white/20"
            >
              PRO
            </div>
          {/if}
        </div>

        <!-- User Details -->
        <div class="space-y-1 sm:space-y-1.5 min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <h2 class="text-lg sm:text-xl md:text-2xl font-bold font-mono text-foreground truncate">
              {displayName}
            </h2>
            <a
              href={profileUrl}
              target="_blank"
              rel="noreferrer"
              class="text-muted-foreground hover:text-primary transition-colors shrink-0"
              title="Open Spotify Profile"
            >
              <ExternalLink class="h-4 w-4" />
            </a>
          </div>

          <div class="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs font-mono text-muted-foreground">
            <div class="flex items-center gap-1">
              <User class="h-3 w-3 sm:h-3.5 sm:w-3.5 text-secondary" />
              <span class="truncate">id: {userId}</span>
            </div>
            {#if email}
              <div class="hidden sm:flex items-center gap-1">
                <Mail class="h-3 w-3 sm:h-3.5 sm:w-3.5 text-accent" />
                <span class="truncate">{email}</span>
              </div>
            {/if}
          </div>
        </div>
      </div>

      <!-- Stats & Tags Section -->
      <div
        class="flex flex-wrap md:flex-col items-center md:items-end gap-2 sm:gap-3 w-full md:w-auto bg-black/10 md:bg-transparent p-3 md:p-0 rounded-xl md:rounded-none border border-white/5 md:border-none"
      >
        <div class="flex items-center gap-1.5 px-2 py-1 bg-white/5 rounded-lg border border-white/5">
          <Users class="h-3.5 w-3.5 text-primary" />
          <span class="text-[11px] sm:text-xs font-mono font-bold text-foreground">
            {followers.toLocaleString()}
          </span>
          <span class="text-[9px] sm:text-[10px] font-mono text-muted-foreground uppercase ml-0.5">
            Followers
          </span>
        </div>

        <div class="flex items-center gap-2">
          <Badge variant="primary" class="text-[8px] px-2 py-0.5">
            <CreditCard class="h-2.5 w-2.5" />
            {product.toUpperCase()}
          </Badge>
          <Badge variant="primary" class="text-[8px] px-2 py-0.5">
            <MapPin class="h-2.5 w-2.5" />
            {country}
          </Badge>
        </div>
      </div>
    </div>
  </GlassCard>
{/if}
