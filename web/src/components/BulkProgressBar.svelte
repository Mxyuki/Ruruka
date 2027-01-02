<script lang="ts">
  import type { BulkProgress } from '../state/mediaList.svelte';
  import { bulkPaceNote, formatBulkTime } from './bulkTime';

  interface Props {
    progress: BulkProgress;
    /** What changes, such as « note », and what is done to it, such as « réécrites ». */
    unit: string;
    doneLabel: string;
  }

  let { progress, unit, doneLabel }: Props = $props();
</script>

<!-- Avancement d'une mise à jour en série -->
<div class="bulk">
  <progress max={progress.total} value={progress.done}></progress>
  <p>
    <span class="counter">{progress.done} / {progress.total}</span> {unit}s {doneLabel}
    {#if progress.remainingRequests > 0}<span class="faint">· encore {formatBulkTime(progress.remainingRequests)}</span>{/if}
  </p>
  <p class="faint hint">{bulkPaceNote(unit)} Comme ça, AniList ne nous bloque pas.</p>
</div>

<style>
  .bulk {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
  }

  progress {
    width: 100%;
    height: 14px;
    accent-color: var(--colorStar);
  }

  .counter {
    font-family: var(--fontFile);
    font-weight: 700;
  }

  .hint {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
