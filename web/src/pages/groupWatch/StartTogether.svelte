<script lang="ts">
  import Toggle from '../../components/Toggle.svelte';
  import { startTogether } from '../../state/startTogether.svelte';
</script>

<Toggle
  checked={startTogether.isEnabled}
  label="Attendre que tout le monde ait chargé avant de lancer l’épisode"
  onchange={(isEnabled) => startTogether.setEnabled(isEnabled)}
/>
{#if startTogether.waitingIds.length}
  <div>
    <p class="muted">En pause : {startTogether.waitingNames} charge encore…</p>
    <button class="btn btn-secondary btn-sm" type="button" onclick={() => startTogether.startAnyway()}>Lancer quand même</button>
  </div>
{/if}

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space3);
  }

  p {
    margin: 0;
  }
</style>
