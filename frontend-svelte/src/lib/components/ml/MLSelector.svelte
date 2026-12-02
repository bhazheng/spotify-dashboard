<script lang="ts">
  import {
    BrainCircuit,
    Compass,
    FastForward,
    Flame,
    GitMerge,
    Layers,
    Orbit,
    Radio,
    UserCheck
  } from 'lucide-svelte';
  import type { MLModelType } from '$lib/types';
  import { cn } from '$lib/utils/cn';

  export interface MLModelDescriptor {
    id: MLModelType;
    name: string;
    badge: string;
    description: string;
  }

  export const ML_MODELS: MLModelDescriptor[] = [
    {
      id: 'personality',
      name: 'Musical Personality & MBTI',
      badge: 'AI Archetype',
      description: 'Decodes your auditory psyche across 4 behavioral spectrums.'
    },
    {
      id: 'capsule',
      name: 'Time-Travel Sound Capsule',
      badge: 'Temporal AI',
      description: 'Reconstructs nostalgic sound capsules for specific years and months.'
    },
    {
      id: 'anomaly',
      name: 'Anomaly Rediscovery',
      badge: 'Outlier Gem',
      description: 'Excavates once-hyper-fixated tracks you abruptly abandoned.'
    },
    {
      id: 'obsession',
      name: 'Obsession Lifecycle',
      badge: 'Half-Life Decay',
      description: 'Models the surge, peak, and burnout decay curve of songs.'
    },
    {
      id: 'markov',
      name: 'Markov Next-Track Predictor',
      badge: 'Markov Chain',
      description: 'Predicts the mathematically most likely next track you will play.'
    },
    {
      id: 'skip',
      name: 'Deep Skip Classifier',
      badge: 'Fatigue Analysis',
      description: 'Detects track fatigue and predicts high-skip probability drivers.'
    },
    {
      id: 'migration',
      name: 'Musical DNA Migration',
      badge: 'Taste Drift',
      description: 'Visualizes era-to-era shifts in your dominant soundscapes.'
    },
    {
      id: 'kmeans',
      name: 'Context Lifestyle Clusterer',
      badge: 'K-Means k=4',
      description: 'Unsupervised clustering of your daily listening rituals.'
    },
    {
      id: 'taste',
      name: 'Taste Evolution Galaxy',
      badge: 'Cosine Galaxy',
      description: 'Interactive multi-year constellation of your musical universe.'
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

<div class={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3', className)}>
  {#each ML_MODELS as model (model.id)}
    {@const isSelected = selectedModel === model.id}
    {@const isCached = loadedModels.includes(model.id)}
    <button
      type="button"
      aria-pressed={isSelected}
      onclick={() => onSelect(model.id)}
      class={cn(
        'p-4 text-left border flex flex-col justify-between gap-3 relative overflow-hidden group cursor-pointer select-none',
        'transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.98]',
        isSelected
          ? 'rounded-[28px] bg-[#00522f] text-[#8afdb9] border-[#6de09f]/50 shadow-sm'
          : 'rounded-[20px] bg-[#191d1a] text-[#e2e3df] border-[#404942]/40 hover:bg-[#1d211e] hover:border-[#8a938b]/60 hover:rounded-[24px]'
      )}
    >
      <div class="flex items-start justify-between w-full gap-2">
        <div
          class={cn(
            'p-2.5 shrink-0 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
            isSelected
              ? 'rounded-[18px] bg-[#6de09f] text-[#00391f] scale-105'
              : 'rounded-[14px] bg-[#272c28] text-[#6de09f] group-hover:bg-[#323733]'
          )}
        >
          {#if model.id === 'personality'}
            <UserCheck class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'capsule'}
            <Radio class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'anomaly'}
            <Compass class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'obsession'}
            <Flame class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'markov'}
            <BrainCircuit class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'skip'}
            <FastForward class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'migration'}
            <GitMerge class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else if model.id === 'kmeans'}
            <Layers class="h-4 w-4 sm:h-5 sm:w-5" />
          {:else}
            <Orbit class="h-4 w-4 sm:h-5 sm:w-5" />
          {/if}
        </div>

        <div class="flex items-center gap-1.5 min-w-0">
          {#if isCached && !isSelected}
            <span
              class="h-2 w-2 rounded-full bg-[#6de09f] shrink-0"
              title="Cached locally"
              aria-label="Cached locally"
            ></span>
          {/if}
          <span
            class={cn(
              'text-[10px] font-mono tabular-nums font-semibold px-2.5 py-0.5 rounded-full border truncate transition-colors',
              isSelected
                ? 'bg-[#6de09f]/20 text-[#8afdb9] border-[#6de09f]/40'
                : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40'
            )}
          >
            {model.badge}
          </span>
        </div>
      </div>

      <div class="space-y-1 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-sm font-bold tracking-tight truncate leading-snug">
            {model.name}
          </h4>
          {#if isSelected}
            <span class="h-2 w-2 rounded-full bg-[#8afdb9] shrink-0"></span>
          {/if}
        </div>
        <p
          class={cn(
            'text-xs line-clamp-2 leading-relaxed',
            isSelected ? 'text-[#8afdb9]/85' : 'text-[#c0c9c0]'
          )}
        >
          {model.description}
        </p>
      </div>
    </button>
  {/each}
</div>
