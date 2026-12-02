<script lang="ts">
  import { AlertCircle, KeyRound, RefreshCw, ShieldAlert, WifiOff } from 'lucide-svelte';
  import Badge from './Badge.svelte';
  import Button from './Button.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { cn } from '$lib/utils/cn';

  interface Props {
    statusCode?: number;
    error?: string;
    message?: string;
    endpoint?: string;
    onRetry?: () => void;
    class?: string;
  }

  let {
    statusCode = 500,
    error = 'API Request Failed',
    message = 'An unexpected error occurred while communicating with the server.',
    endpoint,
    onRetry,
    class: className = ''
  }: Props = $props();

  let isAuthError = $derived(statusCode === 401);
  let isForbidden = $derived(statusCode === 403);
  let isRateLimited = $derived(statusCode === 429);
</script>

<div
  class={cn(
    'rounded-xl border border-destructive/30 bg-destructive/10 p-4 sm:p-5 text-foreground font-mono space-y-3 shadow-lg',
    className
  )}
>
  <div class="flex items-start justify-between gap-3">
    <div class="flex items-center gap-2.5 min-w-0">
      <div class="h-8 w-8 rounded-lg bg-destructive/20 border border-destructive/30 flex items-center justify-center text-destructive shrink-0">
        {#if isAuthError}
          <KeyRound class="h-4 w-4" />
        {:else if isForbidden}
          <ShieldAlert class="h-4 w-4" />
        {:else if isRateLimited}
          <WifiOff class="h-4 w-4" />
        {:else}
          <AlertCircle class="h-4 w-4" />
        {/if}
      </div>

      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <Badge variant="destructive" class="text-[10px] px-2 py-0.5">
            HTTP {statusCode}
          </Badge>
          <span class="text-xs font-bold text-destructive truncate">{error}</span>
        </div>
        {#if endpoint}
          <span class="text-[10px] text-muted-foreground block truncate mt-0.5">
            Endpoint: {endpoint}
          </span>
        {/if}
      </div>
    </div>

    {#if isAuthError}
      <Button size="sm" variant="primary" onclick={() => authStore.login()}>
        Reconnect
      </Button>
    {:else if onRetry}
      <Button size="sm" variant="outline" onclick={onRetry}>
        <RefreshCw class="h-3.5 w-3.5" />
        <span>Retry</span>
      </Button>
    {/if}
  </div>

  <div class="p-2.5 rounded-lg bg-black/40 border border-white/5 text-[11px] text-muted-foreground leading-relaxed">
    <strong class="text-foreground block mb-0.5">Diagnostic Reason:</strong>
    <span>{message}</span>
  </div>
</div>
