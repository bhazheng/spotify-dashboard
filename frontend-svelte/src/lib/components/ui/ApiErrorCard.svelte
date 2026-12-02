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
    'rounded-[28px] bg-error-container text-on-error-container p-5 sm:p-6 font-sans space-y-3.5 shadow-sm',
    className
  )}
>
  <div class="flex items-start justify-between gap-3">
    <div class="flex items-center gap-3 min-w-0">
      <div class="h-10 w-10 rounded-2xl bg-error text-on-error flex items-center justify-center shrink-0">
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
          <Badge variant="outline" class="bg-error text-on-error border-transparent font-mono tabular-nums text-[10px] px-2.5 py-0.5">
            HTTP {statusCode}
          </Badge>
          <span class="type-title-medium text-on-error-container truncate">{error}</span>
        </div>
        {#if endpoint}
          <span class="text-[11px] font-mono text-on-error-container/80 block truncate mt-0.5">
            Endpoint: {endpoint}
          </span>
        {/if}
      </div>
    </div>

    {#if isAuthError}
      <Button size="sm" variant="filled" onclick={() => authStore.login()}>
        Reconnect
      </Button>
    {:else if onRetry}
      <Button
        size="sm"
        variant="tonal"
        onclick={onRetry}
        class="bg-on-error-container/15 text-on-error-container hover:bg-on-error-container/25"
      >
        <RefreshCw class="h-3.5 w-3.5" />
        <span>Retry</span>
      </Button>
    {/if}
  </div>

  <div class="p-3.5 rounded-2xl bg-black/20 text-xs text-on-error-container/90 leading-relaxed">
    <strong class="text-on-error-container font-semibold block mb-0.5">Diagnostic Reason</strong>
    <span>{message}</span>
  </div>
</div>
