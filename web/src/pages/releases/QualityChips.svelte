<script lang="ts">
  import type { ReleaseDetails } from '../../lib/bridge';
  import { codecLabels, sourceLabels } from './releaseLabels';

  interface Props {
    details: ReleaseDetails;
  }

  let { details }: Props = $props();
</script>

<span class="qualities">
  {#if details.resolution}<span class="quality is-resolution" class:is-high={details.resolution >= 1080}>{details.resolution}p</span>{/if}
  {#if details.source}<span class="quality">{sourceLabels[details.source]}</span>{/if}
  {#if details.codec}<span class="quality">{codecLabels[details.codec]}</span>{/if}
  {#if details.language === 'multi' && details.isFrenchListed}
    <span class="quality is-french" title="Le nom du fichier cite le français parmi ses langues">français cité</span>
  {/if}
  {#if details.isDubOnly}<span class="quality is-dub" title="Doublage, sans mention des voix japonaises">doublage</span>{/if}
</span>

<style>
  .qualities {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .quality {
    padding: 0 8px;
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    background: var(--colorPaper);
    font-size: var(--fontSizeXs);
    font-weight: 800;
    white-space: nowrap;
  }

  .is-resolution {
    background: var(--colorCollar);
  }

  .is-high {
    background: var(--colorSky);
  }

  .is-french {
    background: var(--colorStar);
  }

  .is-dub {
    background: var(--colorStrawberry);
  }
</style>
