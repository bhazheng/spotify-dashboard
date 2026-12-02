<script lang="ts">
  import {
    Activity,
    BrainCircuit,
    Compass,
    FastForward,
    Flame,
    GitMerge,
    Layers,
    Network,
    UserCheck
  } from 'lucide-svelte';
  import type { MLModelType } from '$lib/types';
  import { M3Shape, type M3ShapeKind } from '$lib/components/ui';
  import { cn } from '$lib/utils/cn';

  export interface MLModelDescriptor {
    id: MLModelType;
    name: string;
    badge: string;
    description: string;
    shape: M3ShapeKind;
  }

  export const ML_MODELS: MLModelDescriptor[] = [
    {
      id: 'personality',
      name: 'Musical Personality & Archetype',
      badge: 'Archetype',
      description: 'Decodes your local-time listening psyche across four behavioral dimensions.',
      shape: 'softBurst'
    },
    {
      id: 'similarity',
      name: 'Artist Similarity Graph',
      badge: 'PPMI + Cosine',
      description: 'Session co-occurrence network and community orbits across your core artists.',
      shape: 'cookie7'
    },
    {
      id: 'drift',
      name: 'Taste Drift & Pivots',
      badge: 'JSD Change-Points',
      description: 'Detects exact quarters where your listening distribution shifted most sharply.',
      shape: 'pill'
    },
    {
      id: 'anomaly',
      name: 'Forgotten Gems',
      badge: 'Drop-Offs',
      description: 'Excavates once-looped tracks across 10 years you abruptly left behind.',
      shape: 'clover4'
    },
    {
      id: 'obsession',
      name: 'Obsession Half-Life',
      badge: 'Exp Decay',
      description: 'Fits post-peak exponential decay curves and half-life days for top songs.',
      shape: 'flower'
    },
    {
      id: 'markov',
      name: 'Next-Track Predictor',
      badge: 'Markov Chain',
      description: 'Laplace-smoothed Markov transitions with session co-occurrence fallback.',
      shape: 'sunny'
    },
    {
      id: 'skip',
      name: 'Skip & Fatigue Insights',
      badge: 'Empirical Bayes',
      description: 'Beta-Binomial smoothed fatigue scoring and local time-of-day skip risk.',
      shape: 'cookie9'
    },
    {
      id: 'migration',
      name: 'Era Drift & Diversity',
      badge: 'Shannon Entropy',
      description: 'Traces multi-year artist dominance shifts and normalized taste entropy.',
      shape: 'arch'
    },
    {
      id: 'kmeans',
      name: 'Listening Contexts',
      badge: 'K-Means++',
      description: 'Clusters listening rituals with circular 24h time encoding and device habits.',
      shape: 'squircle'
    }
  ];

  interface Props {
    selectedModel: MLModelType;
    onSelect: (model: MLModelType) => void;
    loadedModels?: MLModelType[];
    class?: string;
  }

  let {
    selectedModel,
    onSelect,
    loadedModels = [],
    class: className = ''
  }: Props = $props();
</script>

<div class={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5', className)}>
  {#each ML_MODELS as model (model.id)}
    {@const isSelected = selectedModel === model.id}
    {@const isLoaded = loadedModels.includes(model.id)}
    <button
      type="button"
      aria-pressed={isSelected}
      onclick={() => onSelect(model.id)}
      class={cn(
        'm3-state-layer p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 relative group cursor-pointer select-none',
        'transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-[0.98]',
        isSelected
          ? 'rounded-[32px] bg-primary-container text-on-primary-container shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)]'
          : 'rounded-[24px] bg-surface-container text-on-surface hover:bg-surface-container-high hover:rounded-[28px]'
      )}
    >
      <div class="flex items-start justify-between w-full gap-3">
        <M3Shape
          shape={model.shape}
          size={48}
          tone="none"
          class={cn(
            'transition-transform duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
            isSelected
              ? '[&>svg]:text-primary scale-105 drop-shadow-sm'
              : '[&>svg]:text-surface-container-high group-hover:scale-105'
          )}
        >
          <span class={isSelected ? 'text-on-primary' : 'text-primary'}>
            {#if model.id === 'personality'}
              <UserCheck class="h-5 w-5" />
            {:else if model.id === 'similarity'}
              <Network class="h-5 w-5" />
            {:else if model.id === 'drift'}
              <Activity class="h-5 w-5" />
            {:else if model.id === 'anomaly'}
              <Compass class="h-5 w-5" />
            {:else if model.id === 'obsession'}
              <Flame class="h-5 w-5" />
            {:else if model.id === 'markov'}
              <BrainCircuit class="h-5 w-5" />
            {:else if model.id === 'skip'}
              <FastForward class="h-5 w-5" />
            {:else if model.id === 'migration'}
              <GitMerge class="h-5 w-5" />
            {:else}
              <Layers class="h-5 w-5" />
            {/if}
          </span>
        </M3Shape>

        <div class="flex items-center gap-2 min-w-0">
          {#if isLoaded && !isSelected}
            <span
              class="h-2 w-2 rounded-full bg-primary shrink-0"
              title="Ready in session"
              aria-label="Ready in session"
            ></span>
          {/if}
          <span
            class={cn(
              'type-label-medium px-3 py-1 rounded-full truncate transition-colors',
              isSelected
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-high text-on-surface-variant group-hover:bg-surface-container-highest group-hover:text-on-surface'
            )}
          >
            {model.badge}
          </span>
        </div>
      </div>

      <div class="space-y-1 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <h4 class="type-title-medium truncate">
            {model.name}
          </h4>
          {#if isSelected}
            <span class="h-2 w-2 rounded-full bg-on-primary-container shrink-0"></span>
          {/if}
        </div>
        <p
          class={cn(
            'type-body-medium text-xs line-clamp-2 leading-relaxed',
            isSelected ? 'text-on-primary-container/85' : 'text-on-surface-variant'
          )}
        >
          {model.description}
        </p>
      </div>
    </button>
  {/each}
</div>
