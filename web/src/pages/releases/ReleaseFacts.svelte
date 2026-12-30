<script lang="ts">
  import type { MediaDetails } from '../../api/queries/media';
  import Icon from '../../components/Icon.svelte';
  import { formatFileSize, formatRelativeTime } from '../../lib/format';
  import MagnetButtons from './MagnetButtons.svelte';
  import type { PlacedRelease } from './releaseTopic';

  interface Props {
    media: MediaDetails;
    /** The files behind the download button: one release, or a whole pack. */
    releases: PlacedRelease[];
    sizeBytes: number;
    seeders: number;
    seedersHint: string;
    /** Files of a pack that nobody shares any more. */
    deadCount?: number;
    /** Unix seconds. */
    publishedAt: number;
    /** The release's page on the search site; a pack has none of its own. */
    pageUrl?: string;
  }

  let { media, releases, sizeBytes, seeders, seedersHint, deadCount = 0, publishedAt, pageUrl }: Props = $props();

  const fewSeeders = 3;
</script>

<!-- Taille, partage, date et liens, alignés d'une ligne à l'autre -->
<div class="facts">
  <span class="size">{formatFileSize(sizeBytes)}</span>
  <span class="seeders" class:is-none={!seeders || deadCount} class:is-low={seeders <= fewSeeders} title={seedersHint}>
    {#if seeders && deadCount}{deadCount} sans seeder{:else}{seeders} seeder{seeders > 1 ? 's' : ''}{/if}
  </span>
  <span class="date faint" title={new Date(publishedAt * 1000).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}>
    {formatRelativeTime(publishedAt)}
  </span>
  <span class="links">
    <MagnetButtons {media} {releases} />
    {#if pageUrl}
      <a class="btn btn-ghost btn-icon" href={pageUrl} target="_blank" rel="noopener noreferrer" title="Voir la page de ce fichier"><Icon name="external" size={14} /></a>
    {/if}
  </span>
</div>

<style>
  .facts {
    display: grid;
    grid-template-columns: 76px 112px 118px 108px;
    align-items: center;
    gap: var(--space2);
    font-size: var(--fontSizeSm);
  }

  .size {
    font-family: var(--fontTitle);
    text-align: right;
    white-space: nowrap;
  }

  .seeders {
    color: var(--colorSuccess);
    font-weight: 800;
    text-align: right;
    white-space: nowrap;
  }

  .seeders.is-low {
    color: var(--colorWarning);
  }

  .seeders.is-none {
    color: var(--colorDanger);
  }

  .date {
    text-align: right;
  }

  .links {
    display: flex;
    justify-content: flex-end;
  }
</style>
