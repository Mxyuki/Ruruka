<script lang="ts">
  import type { MediaDetails } from '../../api/queries/media';
  import Icon from '../../components/Icon.svelte';
  import QualityChips from './QualityChips.svelte';
  import ReleaseFacts from './ReleaseFacts.svelte';
  import ReleaseRow from './ReleaseRow.svelte';
  import { describePack, formatEpisodeNumbers } from './releaseLabels';
  import { missingEpisodes, type ReleasePack } from './releasePacks';

  interface Props {
    media: MediaDetails;
    pack: ReleasePack;
    episodeCount: number | null;
  }

  let { media, pack, episodeCount }: Props = $props();

  let isOpen = $state(false);
  const missing = $derived(pack.isNumberedBySeason ? [] : missingEpisodes(pack, episodeCount));
  const sampleName = $derived(pack.episodes[0]?.release.name ?? '');
</script>

<li>
  <div class="summary">
    <button class="identity" type="button" aria-expanded={isOpen} onclick={() => (isOpen = !isOpen)}>
      <span class="chevron" class:is-open={isOpen}><Icon name="chevronDown" size={16} /></span>
      <span class="text">
        <span class="heading">
          <strong>{describePack(pack, episodeCount)}</strong>
          <span class="team">{pack.details.team ?? 'Équipe inconnue'}</span>
          <QualityChips details={pack.details} />
        </span>
        <span class="name" title={sampleName}>{sampleName}</span>
      </span>
    </button>
    <ReleaseFacts
      {media}
      releases={pack.episodes}
      sizeBytes={pack.sizeBytes}
      seeders={pack.fewestSeeders}
      seedersHint="Seeders de l’épisode le moins partagé : {pack.fewestSeeders}{pack.deadCount ? ` · épisodes sans seeder : ${pack.deadCount}` : ''}"
      deadCount={pack.deadCount}
      publishedAt={pack.latestAt}
    />
  </div>

  {#if isOpen}
    <div class="content">
      {#if missing.length}<p class="missing">Il manque : {formatEpisodeNumbers(missing)}.</p>{/if}
      <ul>
        {#each pack.episodes as placed (placed.release.pageUrl)}
          <ReleaseRow {media} {placed} content="Épisode {placed.firstEpisode}" />
        {/each}
      </ul>
    </div>
  {/if}
</li>

<style>
  li {
    content-visibility: auto;
    contain-intrinsic-size: auto 68px;
  }

  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2) var(--space4);
    padding: var(--space3) var(--space4);
  }

  .identity {
    display: flex;
    flex: 1 1 380px;
    align-items: center;
    gap: var(--space3);
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    font: inherit;
    text-align: left;
  }

  .chevron {
    display: inline-flex;
    transition: transform 0.25s var(--easeSpring);
  }

  .chevron.is-open {
    transform: rotate(180deg);
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px var(--space3);
  }

  .team {
    color: var(--textSoft);
    font-weight: 700;
  }

  .name {
    overflow: hidden;
    color: var(--textFaint);
    font-size: var(--fontSizeXs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* <-- Le contenu du pack, en retrait sur la page suivante du carnet --> */
  .content {
    padding: var(--space3) 0 0 var(--space5);
    border-top: 1px dashed var(--colorLineStrong);
    background: var(--colorSunken);
  }

  .content ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .content ul > :global(li + li) {
    border-top: 1px dashed var(--colorLineStrong);
  }

  .missing {
    padding: 0 var(--space4) var(--space2);
    color: var(--textSoft);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
