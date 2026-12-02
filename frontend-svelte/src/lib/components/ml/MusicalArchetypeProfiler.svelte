<script lang="ts">
  import { Check, Clock, Compass, Moon, Shield, Sparkles, UserCheck } from 'lucide-svelte';
  import { Badge, GlassCard, ProgressBar } from '$lib/components/ui';
  import type { PersonalityProfile } from '$lib/types';

  interface Props {
    data: PersonalityProfile | null;
  }

  let { data }: Props = $props();
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-primary flex items-center gap-2 flex-wrap">
        <UserCheck class="h-5 w-5 text-primary shrink-0" />
        <span>Musical Personality &amp; Archetype Profiler</span>
        <Badge variant="primary" class="text-[8px]">MBTI Audio AI</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Multi-dimensional psychological classification decoding your auditory identity.
      </p>
    </div>

    {#if data}
      <Badge variant="primary" class="text-xs px-2.5 py-1 self-start sm:self-auto">
        <Sparkles class="h-3 w-3" />
        <span>{data.archetypeBadge}</span>
      </Badge>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if !data}
      <div class="h-48 flex flex-col items-center justify-center gap-2 text-center">
        <UserCheck class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">No listening profile available yet.</p>
        <p class="text-[10px] font-mono text-muted-foreground/70 max-w-sm">
          Ingest streaming history into your vault to compute your behavioral MBTI audio archetype.
        </p>
      </div>
    {:else}
      <!-- Archetype Hero Card -->
      <div class="p-4 sm:p-5 rounded-xl bg-black/30 border border-primary/20 space-y-2.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <Shield class="h-5 w-5 text-primary shrink-0" />
            <h4 class="text-lg sm:text-xl font-mono font-bold text-foreground">
              {data.archetypeTitle}
            </h4>
          </div>
          <Badge variant="outline" class="text-[10px]">
            Decade: {data.musicSignature.topDecade}
          </Badge>
        </div>

        <p class="text-xs font-mono text-primary italic font-semibold">
          "{data.tagline}"
        </p>
        <p class="text-xs font-mono text-muted-foreground leading-relaxed">
          {data.summary}
        </p>

        <div class="flex flex-wrap gap-2 pt-1.5">
          {#each data.dominantTraits as trait (trait)}
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-[10px] font-mono text-foreground">
              <Check class="h-3 w-3 text-[#b8bb26]" />
              <span>{trait}</span>
            </span>
          {/each}
        </div>
      </div>

      <!-- 4 Behavioral Spectrum Bars -->
      <div class="space-y-3">
        <h5 class="text-xs font-mono text-muted-foreground uppercase tracking-wider">
          Auditory Behavioral Spectrums
        </h5>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {#each data.dimensions as dim (dim.name)}
            <div class="p-3.5 sm:p-4 rounded-xl bg-black/25 border border-white/5 space-y-2.5">
              <div class="flex justify-between items-center text-xs font-mono font-bold text-foreground">
                <span>{dim.name}</span>
                <span class="text-primary">{dim.score}%</span>
              </div>

              <div class="space-y-1.5">
                <div class="relative">
                  <ProgressBar value={dim.score} max={100} heightClass="h-2" colorClass="bg-primary" />
                  <div
                    class="absolute top-0 bottom-0 left-1/2 w-px bg-white/20 pointer-events-none"
                    aria-hidden="true"
                  ></div>
                </div>
                <div class="flex justify-between text-[9px] font-mono text-muted-foreground">
                  <span>{dim.leftLabel}</span>
                  <span>{dim.rightLabel}</span>
                </div>
              </div>

              <p class="text-[10px] font-mono text-muted-foreground/85 leading-relaxed">
                {dim.description}
              </p>
            </div>
          {/each}
        </div>
      </div>

      <!-- Listening DNA Signature Insights -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <div class="p-3 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-1">
          <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
            <Compass class="h-3 w-3 text-secondary" /> Loyalty Rate
          </span>
          <span class="text-base font-mono font-bold text-foreground">
            {data.musicSignature.loyaltyRate}%
          </span>
        </div>

        <div class="p-3 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-1">
          <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
            <Moon class="h-3 w-3 text-accent" /> Night Hours
          </span>
          <span class="text-base font-mono font-bold text-foreground">
            {data.musicSignature.nocturnalRatio}%
          </span>
        </div>

        <div class="p-3 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-1">
          <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
            <Clock class="h-3 w-3 text-primary" /> Avg Session
          </span>
          <span class="text-base font-mono font-bold text-foreground">
            {data.musicSignature.sessionEnduranceMins}m
          </span>
        </div>

        <div class="p-3 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-1">
          <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5">
            <Sparkles class="h-3 w-3 text-[#b8bb26]" /> Completion
          </span>
          <span class="text-base font-mono font-bold text-foreground">
            {data.musicSignature.skipTolerance}%
          </span>
        </div>
      </div>
    {/if}
  </div>
</GlassCard>
