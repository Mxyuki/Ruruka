<script lang="ts">
  import type { MediaDetails } from '../../api/queries/media';
  import QualityChips from './QualityChips.svelte';
  import ReleaseFacts from './ReleaseFacts.svelte';
  import type { PlacedRelease } from './releaseTopic';

  interface Props {
    media: MediaDetails;
    placed: PlacedRelease;
    /** What it holds: « Intégrale », « Épisodes 1 à 12 »… */
    content: string;
  }

  let { media, placed, content }: Props = $props();

  const release = $derived(placed.release);
</script>

<li class:is-dead={!release.seeders}>
  <div class="identity">
    <p class="heading"><strong>{content}</strong> <span class="team">{release.details.team ?? 'Équipe inconnue'}</span> <QualityChips details={release.details} /></p>
    <p class="name" title={release.name}>{release.name}</p>
  </div>
  <ReleaseFacts
    {media}
    releases={[placed]}
    sizeBytes={release.sizeBytes}
    seeders={release.seeders}
    seedersHint="{release.seeders} seeders, {release.leechers} leechers"
    publishedAt={release.publishedAt}
    pageUrl={release.pageUrl}
  />
</li>

<style>
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2) var(--space4);
    padding: var(--space3) var(--space4);
    content-visibility: auto;
    contain-intrinsic-size: auto 68px;
  }

  .identity {
    flex: 1 1 380px;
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

  /* <-- Plus personne ne partage ce fichier --> */
  .is-dead .identity {
    opacity: 0.55;
  }
</style>
