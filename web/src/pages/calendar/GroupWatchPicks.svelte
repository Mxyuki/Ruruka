<script lang="ts">
  import type { ListEntry } from '../../api/types';
  import { sharedWatches } from '../../state/sharedWatches.svelte';

  interface Props {
    onpick: (entry: ListEntry) => void;
  }

  let { onpick }: Props = $props();

  /** Group watches shown before « +N autres ». */
  const shownByDefault = 8;
  const statusRank: Partial<Record<ListEntry['status'], number>> = { CURRENT: 0, REPEATING: 0, PAUSED: 1, PLANNING: 2 };

  let isExpanded = $state(false);

  // <-- En cours d'abord, puis les plus récemment touchés : ce sont eux qu'on planifie le plus souvent -->
  const ongoing = $derived(
    sharedWatches.entries
      .filter((entry) => statusRank[entry.status] !== undefined)
      .sort((a, b) => (statusRank[a.status] ?? 0) - (statusRank[b.status] ?? 0) || b.updatedAt - a.updatedAt),
  );
  const shown = $derived(isExpanded ? ongoing : ongoing.slice(0, shownByDefault));
</script>

{#if ongoing.length}
  <!-- Raccourci : les group watch en cours ou prévus s'attachent en un clic, avec leurs participants -->
  <div class="picks">
    <span class="faint label">Tes group watch :</span>
    {#each shown as entry (entry.mediaId)}
      {@const partners = sharedWatches.partnersOf(entry)}
      <button class="pick" type="button" title={partners.length ? `Avec ${partners.map((partner) => partner.name).join(', ')}` : undefined} onclick={() => onpick(entry)}>
        <img src={entry.media.coverImage.medium} alt="" loading="lazy" width="24" height="24" />
        <span>{entry.media.title.userPreferred}</span>
      </button>
    {/each}
    {#if ongoing.length > shownByDefault}
      <button class="more" type="button" onclick={() => (isExpanded = !isExpanded)}>
        {isExpanded ? 'Moins' : `+${ongoing.length - shownByDefault} autres`}
      </button>
    {/if}
  </div>
{/if}

<style>
  .picks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
    margin-bottom: var(--space2);
  }

  .label {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 240px;
    padding: 3px 10px 3px 3px;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorPaper);
    font-size: var(--fontSizeSm);
    font-weight: 800;
  }

  .pick:hover {
    background: var(--colorBlond);
  }

  .pick img {
    flex: none;
    width: 24px;
    height: 24px;
    border: var(--outlineThin);
    border-radius: 50%;
    object-fit: cover;
  }

  .more {
    padding: 3px 10px;
    border: var(--outlineThin);
    border-style: dashed;
    border-radius: var(--radiusPill);
    background: none;
    color: var(--textSoft);
    font-size: var(--fontSizeSm);
    font-weight: 800;
    cursor: pointer;
  }

  .more:hover {
    background: var(--colorBlond);
    color: var(--textMain);
  }

  .pick span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
