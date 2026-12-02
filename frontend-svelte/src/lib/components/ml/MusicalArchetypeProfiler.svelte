<script lang="ts">
  import { Check, Clock, Compass, Moon, Shield, Sparkles, UserCheck } from 'lucide-svelte';
  import { Badge, GlassCard, ProgressBar } from '$lib/components/ui';
  import type { PersonalityProfile } from '$lib/types';

  interface Props {
    data: PersonalityProfile | null;
  }

  let { data }: Props = $props();
</script>

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <UserCheck class="h-5 w-5 text-[#6de09f] shrink-0" />
        <span>Musical Personality &amp; Archetype Profiler</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/35 text-[10px] px-2.5 py-0.5"
        >
          MBTI Audio AI
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Multi-dimensional psychological classification decoding your auditory identity.
      </p>
    </div>

    {#if data}
      <Badge
        variant="primary"
        class="rounded-full bg-[#6de09f] text-[#00391f] border-[#6de09f] text-xs px-3 py-1 self-start sm:self-auto"
      >
        <Sparkles class="h-3 w-3" />
        <span>{data.archetypeBadge}</span>
      </Badge>
    {/if}
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if !data}
      <div class="h-48 flex flex-col items-center justify-center gap-2 text-center">
        <UserCheck class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">No listening profile available yet.</p>
        <p class="text-xs text-[#8a938b] max-w-sm">
          Ingest streaming history into your vault to compute your behavioral MBTI audio archetype.
        </p>
      </div>
    {:else}
      <!-- Archetype Hero Card -->
      <div class="p-5 rounded-[24px] bg-[#1d211e] border border-[#6de09f]/25 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2.5">
            <div class="p-2 rounded-[14px] bg-[#00522f] text-[#8afdb9] shrink-0">
              <Shield class="h-5 w-5" />
            </div>
            <h4 class="text-lg sm:text-xl font-bold tracking-tight text-[#e2e3df]">
              {data.archetypeTitle}
            </h4>
          </div>
          <Badge
            variant="outline"
            class="rounded-full bg-[#272c28] text-[#b7c4ff] border-[#404942]/50 text-[10px] font-mono tabular-nums px-2.5 py-0.5"
          >
            Decade: {data.musicSignature.topDecade}
          </Badge>
        </div>

        <p class="text-sm font-semibold text-[#6de09f]">
          "{data.tagline}"
        </p>
        <p class="text-xs text-[#c0c9c0] leading-relaxed">
          {data.summary}
        </p>

        <div class="flex flex-wrap gap-2 pt-1.5">
          {#each data.dominantTraits as trait (trait)}
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#272c28] border border-[#404942]/40 text-xs text-[#e2e3df]">
              <Check class="h-3.5 w-3.5 text-[#6de09f]" />
              <span>{trait}</span>
            </span>
          {/each}
        </div>
      </div>

      <!-- 4 Behavioral Spectrum Bars -->
      <div class="space-y-3">
        <h5 class="text-xs font-bold tracking-wider uppercase text-[#8a938b]">
          Auditory Behavioral Spectrums
        </h5>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {#each data.dimensions as dim (dim.name)}
            <div class="p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 space-y-2.5">
              <div class="flex justify-between items-center text-xs font-bold tracking-tight text-[#e2e3df]">
                <span>{dim.name}</span>
                <span class="font-mono tabular-nums text-[#6de09f]">{dim.score}%</span>
              </div>

              <div class="space-y-1.5">
                <div class="relative">
                  <ProgressBar
                    value={dim.score}
                    max={100}
                    heightClass="h-2.5"
                    class="bg-[#323733]"
                    colorClass="bg-[#6de09f]"
                  />
                  <div
                    class="absolute top-0 bottom-0 left-1/2 w-px bg-[#8a938b]/40 pointer-events-none"
                    aria-hidden="true"
                  ></div>
                </div>
                <div class="flex justify-between text-[10px] font-mono tabular-nums text-[#8a938b]">
                  <span>{dim.leftLabel}</span>
                  <span>{dim.rightLabel}</span>
                </div>
              </div>

              <p class="text-xs text-[#c0c9c0] leading-relaxed">
                {dim.description}
              </p>
            </div>
          {/each}
        </div>
      </div>

      <!-- Listening DNA Signature Insights -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/40 flex flex-col gap-1">
          <span class="text-[11px] text-[#c0c9c0] flex items-center gap-1.5">
            <Compass class="h-3.5 w-3.5 text-[#b7c4ff]" /> Loyalty Rate
          </span>
          <span class="text-lg font-mono tabular-nums font-bold text-[#e2e3df]">
            {data.musicSignature.loyaltyRate}%
          </span>
        </div>

        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/40 flex flex-col gap-1">
          <span class="text-[11px] text-[#c0c9c0] flex items-center gap-1.5">
            <Moon class="h-3.5 w-3.5 text-[#ffb599]" /> Night Hours
          </span>
          <span class="text-lg font-mono tabular-nums font-bold text-[#e2e3df]">
            {data.musicSignature.nocturnalRatio}%
          </span>
        </div>

        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/40 flex flex-col gap-1">
          <span class="text-[11px] text-[#c0c9c0] flex items-center gap-1.5">
            <Clock class="h-3.5 w-3.5 text-[#ffd97d]" /> Avg Session
          </span>
          <span class="text-lg font-mono tabular-nums font-bold text-[#e2e3df]">
            {data.musicSignature.sessionEnduranceMins}m
          </span>
        </div>

        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/40 flex flex-col gap-1">
          <span class="text-[11px] text-[#c0c9c0] flex items-center gap-1.5">
            <Sparkles class="h-3.5 w-3.5 text-[#6de09f]" /> Completion
          </span>
          <span class="text-lg font-mono tabular-nums font-bold text-[#e2e3df]">
            {data.musicSignature.skipTolerance}%
          </span>
        </div>
      </div>
    {/if}
  </div>
</GlassCard>
