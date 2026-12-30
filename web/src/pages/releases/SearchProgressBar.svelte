<script lang="ts">
  import { pluralize } from '../../lib/format';
  import type { SearchProgress } from './releaseSearch.svelte';

  interface Props {
    progress: SearchProgress;
    readCount: number;
  }

  let { progress, readCount }: Props = $props();

  const done = $derived(progress.search - 1 + progress.pagesRead / progress.pageCount);
</script>

<!-- Avancement de la lecture du site -->
<div class="reading" role="status">
  <progress max={progress.searchCount} value={done}></progress>
  <p>
    Recherche <span class="counter">{progress.search} / {progress.searchCount}</span>
    {#if progress.pagesRead}· page <span class="counter">{progress.pagesRead} / {progress.pageCount}</span>{/if}
    <span class="faint">· {pluralize(readCount, 'fichier')} lus</span>
  </p>
</div>

<style>
  .reading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2) var(--space4);
    margin-bottom: var(--space5);
  }

  progress {
    flex: 1;
    min-width: 200px;
    max-width: 420px;
    height: 14px;
    accent-color: var(--colorStar);
  }

  .counter {
    font-family: var(--fontFile);
    font-weight: 700;
  }
</style>
