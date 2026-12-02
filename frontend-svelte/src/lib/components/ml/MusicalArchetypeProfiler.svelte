<script lang="ts">
  import { Check, Clock, Compass, Moon, Shield, Sparkles, UserCheck } from 'lucide-svelte';
  import { Badge, M3Card, M3Chip, M3Shape, ProgressBar } from '$lib/components/ui';
  import type { PersonalityProfile } from '$lib/types';

  interface Props {
    data: PersonalityProfile | null;
  }

  let { data }: Props = $props();
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Musical Personality &amp; Archetype
        </h3>
        <Badge variant="secondary">MBTI Audio Profile</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Multi-dimensional behavioral classification decoding your listening identity.
      </p>
    </div>

    {#if data}
      <M3Chip selected variant="filter" size="md" class="self-start sm:self-auto pointer-events-none">
        <Sparkles class="h-3.5 w-3.5 shrink-0" />
        <span>{data.archetypeBadge}</span>
      </M3Chip>
    {/if}
  </div>

  {#if !data}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="softBurst" size={56} tone="surface">
        <UserCheck class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">No listening profile available yet.</p>
      <p class="type-body-medium text-on-surface-variant max-w-sm">
        Ingest streaming history into your vault to reveal your musical archetype.
      </p>
    </M3Card>
  {:else}
    <!-- Archetype Reveal Banner -->
    <M3Card variant="tonal-primary" radius="2xl" padding="lg" class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-center gap-4 min-w-0">
          <M3Shape
            shape="softBurst"
            size={64}
            tone="none"
            class="[&>svg]:text-primary shrink-0"
          >
            <Shield class="h-7 w-7 text-on-primary" />
          </M3Shape>
          <div class="min-w-0 space-y-1">
            <span class="type-label-medium uppercase tracking-wider text-on-primary-container/80 block">
              Dominant Archetype
            </span>
            <h4 class="type-headline-medium text-on-primary-container truncate">
              {data.archetypeTitle}
            </h4>
          </div>
        </div>

        <span class="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-container-lowest/30 text-on-primary-container type-label-medium tabular-nums self-start sm:self-auto shrink-0">
          Signature Era: {data.musicSignature.topDecade}
        </span>
      </div>

      <p class="type-title-medium text-on-primary-container">
        “{data.tagline}”
      </p>
      <p class="type-body-medium text-on-primary-container/90 leading-relaxed">
        {data.summary}
      </p>

      <div class="flex flex-wrap gap-2 pt-1">
        {#each data.dominantTraits as trait (trait)}
          <span class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary text-on-primary type-label-medium">
            <Check class="h-3.5 w-3.5 shrink-0" />
            <span>{trait}</span>
          </span>
        {/each}
      </div>
    </M3Card>

    <!-- 4 Behavioral Spectrum Meters -->
    <div class="space-y-3">
      <h5 class="type-label-large uppercase tracking-wider text-on-surface-variant">
        Auditory Behavioral Spectrums
      </h5>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        {#each data.dimensions as dim (dim.name)}
          <M3Card
            variant="filled"
            radius="xl"
            padding="md"
            class="bg-surface-container-high space-y-3"
          >
            <div class="flex justify-between items-center gap-2">
              <span class="type-title-medium text-on-surface">{dim.name}</span>
              <span class="type-title-medium tabular-nums text-primary">{dim.score}%</span>
            </div>

            <div class="space-y-2">
              <div class="relative">
                <ProgressBar
                  value={dim.score}
                  max={100}
                  heightClass="h-3"
                  class="bg-surface-container-highest"
                  colorClass="bg-primary"
                />
                <div
                  class="absolute top-0 bottom-0 left-1/2 w-0.5 bg-on-surface/25 pointer-events-none"
                  aria-hidden="true"
                ></div>
              </div>
              <div class="flex justify-between type-label-medium text-on-surface-variant tabular-nums">
                <span>{dim.leftLabel}</span>
                <span>{dim.rightLabel}</span>
              </div>
            </div>

            <p class="type-body-medium text-on-surface-variant text-xs leading-relaxed">
              {dim.description}
            </p>
          </M3Card>
        {/each}
      </div>
    </div>

    <!-- Listening Signature Insights -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
      <M3Card variant="filled" radius="lg" padding="sm" class="bg-surface-container-high flex flex-col gap-1.5">
        <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
          <Compass class="h-3.5 w-3.5 text-secondary shrink-0" />
          <span>Loyalty Rate</span>
        </span>
        <span class="type-headline-small tabular-nums text-on-surface">
          {data.musicSignature.loyaltyRate}%
        </span>
      </M3Card>

      <M3Card variant="filled" radius="lg" padding="sm" class="bg-surface-container-high flex flex-col gap-1.5">
        <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
          <Moon class="h-3.5 w-3.5 text-tertiary shrink-0" />
          <span>Night Hours</span>
        </span>
        <span class="type-headline-small tabular-nums text-on-surface">
          {data.musicSignature.nocturnalRatio}%
        </span>
      </M3Card>

      <M3Card variant="filled" radius="lg" padding="sm" class="bg-surface-container-high flex flex-col gap-1.5">
        <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
          <Clock class="h-3.5 w-3.5 text-chart-4 shrink-0" />
          <span>Avg Session</span>
        </span>
        <span class="type-headline-small tabular-nums text-on-surface">
          {data.musicSignature.sessionEnduranceMins}m
        </span>
      </M3Card>

      <M3Card variant="filled" radius="lg" padding="sm" class="bg-surface-container-high flex flex-col gap-1.5">
        <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
          <Sparkles class="h-3.5 w-3.5 text-primary shrink-0" />
          <span>Completion</span>
        </span>
        <span class="type-headline-small tabular-nums text-on-surface">
          {data.musicSignature.skipTolerance}%
        </span>
      </M3Card>
    </div>
  {/if}
</M3Card>
