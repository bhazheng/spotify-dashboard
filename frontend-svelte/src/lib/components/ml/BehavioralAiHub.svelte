<script lang="ts">
  import { untrack } from 'svelte';
  import { BrainCircuit, Sparkles } from 'lucide-svelte';
  import { ApiError, vaultApi } from '$lib/api/client';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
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

<section class="space-y-5" aria-label="Behavioral AI Hub">
  <!-- Section Header -->
  <GlassCard
    padding="md"
    class="border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
  >
    <div class="space-y-1">
      <div class="flex items-center gap-2 flex-wrap">
        <BrainCircuit class="h-4 w-4 text-primary shrink-0" />
        <span class="font-mono text-xs font-bold uppercase tracking-wider text-primary">
          Behavioral AI Hub
        </span>
        <Badge variant="primary" class="text-[9px]">
          <Sparkles class="h-2.5 w-2.5" />
          <span>9 Server ML Models</span>
        </Badge>
      </div>
      <p class="text-xs font-mono text-muted-foreground">
        Lazy on-demand edge inference with client-side result caching across listening eras.
      </p>
    </div>

    <div class="flex items-center gap-2 text-[10px] font-mono text-muted-foreground shrink-0">
      <span class="px-2.5 py-1 rounded-lg bg-black/30 border border-white/8">
        Cached: <strong class="text-foreground">{loadedModels.length}/9</strong>
      </span>
    </div>
  </GlassCard>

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
    <GlassCard padding="lg" class="border border-white/10 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
        <div class="space-y-2">
          <Skeleton class="h-5 w-64" />
          <Skeleton class="h-3.5 w-80 max-w-full" />
        </div>
        <Skeleton class="h-7 w-28" />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton class="h-28 w-full" />
        <Skeleton class="h-28 w-full" />
        <Skeleton class="h-28 w-full" />
      </div>

      <Skeleton class="h-44 w-full" />
    </GlassCard>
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
