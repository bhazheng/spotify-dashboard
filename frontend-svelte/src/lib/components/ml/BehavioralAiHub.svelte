<script lang="ts">
  import { untrack } from 'svelte';
  import { BrainCircuit, Sparkles } from 'lucide-svelte';
  import { ApiError, vaultApi } from '$lib/api/client';
  import { ApiErrorCard, M3Card, M3Chip, M3LoadingIndicator, M3Shape } from '$lib/components/ui';
  import type {
    Artifact,
    ClusteringResult,
    DateRangeFilter,
    EraMigrationNode,
    MLModelType,
    MarkovResult,
    PersonalityProfile,
    SkipInsights,
    SoundCapsule,
    TasteEvolutionResult,
    TrackLifecycle
  } from '$lib/types';

  import MLSelector from './MLSelector.svelte';
  import MusicalArchetypeProfiler from './MusicalArchetypeProfiler.svelte';
  import SoundCapsuleGenerator from './SoundCapsuleGenerator.svelte';
  import AnomalyRediscovery from './AnomalyRediscovery.svelte';
  import ObsessionLifecycleRadar from './ObsessionLifecycleRadar.svelte';
  import NextTrackRecommender from './NextTrackRecommender.svelte';
  import DeepSkipClassifier from './DeepSkipClassifier.svelte';
  import GenreMigration from './GenreMigration.svelte';
  import ContextClusterer from './ContextClusterer.svelte';
  import TasteEvolutionGalaxy from './TasteEvolutionGalaxy.svelte';

  interface Props {
    userId?: string;
    dateRange?: DateRangeFilter;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
    onSelectArtist?: (artistName: string) => void;
  }

  let { userId, dateRange, onSelectTrack, onSelectArtist }: Props = $props();

  const mlCache = new Map<string, unknown>();
  const inFlight = new Map<string, Promise<unknown>>();

  let selectedModel = $state<MLModelType>('personality');
  let capsulePeriod = $state<string>('ALL');
  let markovSeed = $state<string>('');
  let loadedModels = $state<MLModelType[]>([]);

  let activeData = $state<unknown>(null);
  let loading = $state<boolean>(false);
  let errorObj = $state<{
    statusCode: number;
    error: string;
    message: string;
    endpoint: string;
  } | null>(null);

  let tzOffset = typeof window !== 'undefined' ? new Date().getTimezoneOffset() : 0;

  function resolveParams(
    model: MLModelType,
    period: string,
    seed: string
  ): Record<string, unknown> | undefined {
    if (model === 'capsule' && period && period !== 'ALL') {
      return { targetPeriod: period };
    }
    if (model === 'markov' && seed) {
      return { seedTrack: seed };
    }
    return undefined;
  }

  function buildCacheKey(
    model: MLModelType,
    uid: string | undefined,
    dr: DateRangeFilter | undefined,
    params: Record<string, unknown> | undefined
  ): string {
    const start = dr?.start ?? 0;
    const end = dr?.end ?? 0;
    return `${uid || 'anon'}:${model}:${start}-${end}:tz${tzOffset}:${JSON.stringify(params || {})}`;
  }

  function buildEndpointLabel(
    model: MLModelType,
    dr: DateRangeFilter | undefined,
    params: Record<string, unknown> | undefined
  ): string {
    const qs = new URLSearchParams({ model });
    if (dr?.start) qs.set('start', String(dr.start));
    if (dr?.end) qs.set('end', String(dr.end));
    if (params) qs.set('params', JSON.stringify(params));
    return `/api/vault/ml?${qs.toString()}`;
  }

  function markLoaded(model: MLModelType) {
    if (!loadedModels.includes(model)) {
      loadedModels = [...loadedModels, model];
    }
  }

  let activeRequestKey = '';

  async function loadModel(
    model: MLModelType,
    uid: string | undefined,
    dr: DateRangeFilter | undefined,
    params: Record<string, unknown> | undefined,
    forceRefresh = false
  ) {
    const key = buildCacheKey(model, uid, dr, params);
    activeRequestKey = key;
    errorObj = null;

    if (!forceRefresh && mlCache.has(key)) {
      activeData = mlCache.get(key) ?? null;
      loading = false;
      markLoaded(model);
      return;
    }

    // Preserve visible data when changing sub-parameters (e.g. capsule era or markov seed)
    if (!mlCache.has(key)) {
      const baseKey = buildCacheKey(model, uid, dr, undefined);
      if (params && mlCache.has(baseKey)) {
        activeData = mlCache.get(baseKey) ?? null;
      } else {
        activeData = null;
      }
    }

    loading = true;
    const endpoint = buildEndpointLabel(model, dr, params);

    try {
      let reqPromise = !forceRefresh ? inFlight.get(key) : undefined;
      if (!reqPromise) {
        reqPromise = vaultApi
          .getMlModel<unknown>(model, {
            userId: uid,
            start: dr?.start && dr.start > 0 ? dr.start : undefined,
            end: dr?.end && dr.end > 0 ? dr.end : undefined,
            tzOffset,
            params
          })
          .then((result) => {
            if (result !== undefined) {
              mlCache.set(key, result);
            }
            return result;
          })
          .finally(() => {
            inFlight.delete(key);
          });
        inFlight.set(key, reqPromise);
      }

      const result = await reqPromise;
      if (activeRequestKey === key) {
        activeData = result ?? null;
        markLoaded(model);
      }
    } catch (err) {
      if (activeRequestKey !== key) return;
      if (err instanceof ApiError) {
        errorObj = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || `ML Model "${model}" Failed`,
          message: err.message,
          endpoint: err.endpoint || endpoint
        };
      } else {
        errorObj = {
          statusCode: 500,
          error: `ML Model "${model}" Failed`,
          message: err instanceof Error ? err.message : 'Failed to execute server ML model.',
          endpoint
        };
      }
    } finally {
      if (activeRequestKey === key) {
        loading = false;
      }
    }
  }

  $effect(() => {
    const model = selectedModel;
    const uid = userId;
    const dr = dateRange ? { start: dateRange.start, end: dateRange.end } : undefined;
    const params = resolveParams(model, capsulePeriod, markovSeed);
    untrack(() => {
      void loadModel(model, uid, dr, params, false);
    });
  });

  function handleRetry() {
    const params = resolveParams(selectedModel, capsulePeriod, markovSeed);
    loadModel(selectedModel, userId, dateRange, params, true);
  }

  function handleSelectModel(model: MLModelType) {
    selectedModel = model;
  }
</script>

<section class="space-y-6" aria-label="Behavioral Intelligence">
  <!-- Editorial M3 Expressive Section Header -->
  <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
    <div class="flex items-start gap-3.5">
      <M3Shape shape="softBurst" size={48} tone="primary" class="mt-0.5">
        <BrainCircuit class="h-5 w-5" />
      </M3Shape>
      <div class="space-y-1">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="type-headline-medium text-on-surface">
            Behavioral Intelligence
          </h2>
          <M3Chip selected variant="filter" size="sm">
            <Sparkles class="h-3.5 w-3.5 shrink-0" />
            <span class="tabular-nums">9 Models</span>
          </M3Chip>
        </div>
        <p class="type-body-medium text-on-surface-variant">
          On-demand listening models exploring personality, nostalgia capsules, habit clusters, and taste evolution.
        </p>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <M3Chip variant="suggestion" size="sm" class="pointer-events-none">
        <span class="tabular-nums">
          <strong class="text-primary">{loadedModels.length}/9</strong> explored
        </span>
      </M3Chip>
    </div>
  </div>

  <!-- 9-Model Selector Grid -->
  <MLSelector
    {selectedModel}
    onSelect={handleSelectModel}
    {loadedModels}
  />

  <!-- Active Model Viewport -->
  {#if errorObj}
    <ApiErrorCard
      statusCode={errorObj.statusCode}
      error={errorObj.error}
      message={errorObj.message}
      endpoint={errorObj.endpoint}
      onRetry={handleRetry}
    />
  {:else if loading && activeData === null}
    <M3Card
      variant="filled"
      radius="2xl"
      padding="lg"
      class="min-h-[320px] flex flex-col items-center justify-center gap-4 text-center"
    >
      <M3LoadingIndicator
        size="lg"
        contained
        label="Synthesizing behavioral intelligence..."
      />
      <p class="type-body-medium text-on-surface-variant max-w-sm">
        Computing patterns across your listening history for the selected model.
      </p>
    </M3Card>
  {:else if selectedModel === 'personality'}
    <MusicalArchetypeProfiler data={activeData as PersonalityProfile | null} />
  {:else if selectedModel === 'capsule'}
    <SoundCapsuleGenerator
      data={activeData as SoundCapsule | null}
      selectedPeriod={capsulePeriod}
      onPeriodChange={(p) => (capsulePeriod = p)}
      {loading}
      {onSelectTrack}
      {onSelectArtist}
    />
  {:else if selectedModel === 'anomaly'}
    <AnomalyRediscovery data={activeData as Artifact[] | null} {onSelectTrack} />
  {:else if selectedModel === 'obsession'}
    <ObsessionLifecycleRadar data={activeData as TrackLifecycle[] | null} {onSelectTrack} />
  {:else if selectedModel === 'markov'}
    <NextTrackRecommender
      data={activeData as MarkovResult | null}
      selectedSeed={markovSeed}
      onSeedChange={(s) => (markovSeed = s)}
      {loading}
      {onSelectTrack}
    />
  {:else if selectedModel === 'skip'}
    <DeepSkipClassifier data={activeData as SkipInsights | null} {onSelectArtist} />
  {:else if selectedModel === 'migration'}
    <GenreMigration data={activeData as EraMigrationNode[] | null} {onSelectArtist} />
  {:else if selectedModel === 'kmeans'}
    <ContextClusterer data={activeData as ClusteringResult | null} {onSelectArtist} />
  {:else if selectedModel === 'taste'}
    <TasteEvolutionGalaxy data={activeData as TasteEvolutionResult | null} {onSelectArtist} />
  {/if}
</section>
