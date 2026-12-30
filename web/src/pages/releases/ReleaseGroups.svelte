<script lang="ts">
  import type { MediaDetails } from '../../api/queries/media';
  import Section from '../../components/Section.svelte';
  import PackRow from './PackRow.svelte';
  import ReleaseRow from './ReleaseRow.svelte';
  import RowList from './RowList.svelte';
  import { describeContent } from './releaseLabels';
  import { sortReleases } from './releasePacks';
  import type { PlacedRelease } from './releaseTopic';

  interface Props {
    media: MediaDetails;
    placed: PlacedRelease[];
    /** Set, the releases are already those of this episode, in order. */
    episode?: number;
    /** Episodes a complete pack holds; null when it isn't known. */
    episodeCount: number | null;
    isSingleWork: boolean;
  }

  let { media, placed, episode, episodeCount, isSingleWork }: Props = $props();

  const releaseKey = (item: PlacedRelease) => item.release.pageUrl;
  const sorted = $derived(sortReleases(placed, episodeCount));
</script>

{#snippet releaseRow(item: PlacedRelease)}
  <ReleaseRow {media} placed={item} content={describeContent(item, isSingleWork)} />
{/snippet}

{#if episode !== undefined}
  <Section title="L’épisode {episode}">
    <RowList items={placed} keyOf={releaseKey} row={releaseRow} />
  </Section>
{:else}
  {#if sorted.batches.length}
    <Section title={isSingleWork ? 'Les versions' : 'Les batchs'}>
      <RowList items={sorted.batches} keyOf={releaseKey} row={releaseRow} />
    </Section>
  {/if}
  {#if sorted.packs.length}
    <Section title="Les packs recomposés">
      <p class="note">Des épisodes sortis un par un, rassemblés quand l’équipe, la qualité et l’encodage sont les mêmes. Avec qBittorrent, ils se rangent dans un seul dossier.</p>
      <RowList items={sorted.packs} keyOf={(pack) => pack.key}>
        {#snippet row(pack)}<PackRow {media} {pack} {episodeCount} />{/snippet}
      </RowList>
    </Section>
  {/if}
{/if}

<style>
  .note {
    margin-bottom: var(--space3);
    color: var(--textSoft);
    font-family: var(--fontHand);
    font-size: var(--fontSizeLg);
    font-weight: 400;
  }
</style>
