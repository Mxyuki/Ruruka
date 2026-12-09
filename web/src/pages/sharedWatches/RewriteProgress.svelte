<script lang="ts">
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { formatRewriteTime } from './rewriteTime';

  const progress = $derived(sharedWatches.rewriteProgress);
</script>

<!-- Avancement de la réécriture des notes -->
{#if progress}
  <div class="rewrite">
    <progress max={progress.total} value={progress.done}></progress>
    <p>
      <span class="counter">{progress.done} / {progress.total}</span> notes réécrites
      {#if progress.done < progress.total}<span class="faint">· encore {formatRewriteTime(progress.total - progress.done)}</span>{/if}
    </p>
    <p class="faint hint">On ménage AniList : une note toutes les quelques secondes, pour ne pas se faire bloquer.</p>
  </div>
{/if}

<style>
  .rewrite {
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
