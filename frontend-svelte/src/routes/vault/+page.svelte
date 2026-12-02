<script lang="ts">
  import { VaultDashboard } from '$lib/components/vault';
  import { BehavioralAiHub } from '$lib/components/ml';
</script>

<VaultDashboard>
  {#snippet mlHub({ userId, dateRange, onSelectTrack, onSelectArtist })}
    <BehavioralAiHub
      userId={userId || undefined}
      dateRange={dateRange.start || dateRange.end ? dateRange : undefined}
      {onSelectTrack}
      {onSelectArtist}
    />
  {/snippet}
</VaultDashboard>
