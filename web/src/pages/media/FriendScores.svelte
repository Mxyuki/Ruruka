<script lang="ts">
  import type { FollowingEntry } from '../../api/queries/media';
  import ScoreRing from '../../components/ScoreRing.svelte';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import GroupWatchMark from './GroupWatchMark.svelte';

  interface Props {
    mediaId: number;
    /** Friends who scored the media, scores on 100. */
    scored: FollowingEntry[];
  }

  let { mediaId, scored }: Props = $props();

  const average = $derived(Math.round(scored.reduce((sum, friend) => sum + friend.score, 0) / scored.length));
  const partners = $derived(sharedWatches.aniListPartnersOf(mediaId));
  // <-- Les complices de group watch d'abord, puis les meilleures notes -->
  const ordered = $derived(
    [...scored].sort((a, b) => Number(partners.has(b.name.toLowerCase())) - Number(partners.has(a.name.toLowerCase())) || b.score - a.score),
  );
</script>

<!-- Note des amis : le détail s'ouvre au survol -->
<div class="friend-scores" role="group" aria-label="Notes de tes amis">
  <ScoreRing score={average} label="Tes amis · {scored.length}" />

  <div class="popover card">
    <h3 class="note-label">Les notes de tes amis</h3>
    <ul>
      {#each ordered as friend (friend.name)}
        <li>
          <img src={friend.avatar} alt="" loading="lazy" width="26" height="26" />
          <span class="name">
            <span class="name-text">{friend.name}</span>
            {#if partners.has(friend.name.toLowerCase())}<GroupWatchMark />{/if}
          </span>
          <span class="bar"><span style:width="{friend.score}%"></span></span>
          <strong class="score">{friend.score}</strong>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .friend-scores {
    position: relative;
    border-radius: var(--radiusSticker);
  }

  /* <-- Carte posée sous la pastille, comme une fiche glissée dessous --> */
  .popover {
    position: absolute;
    top: calc(100% + var(--space2));
    left: 0;
    z-index: 4;
    width: 300px;
    max-height: 360px;
    padding: var(--space3);
    overflow-y: auto;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-4px) rotate(-1deg);
    transition: opacity var(--transitionFast), transform 0.2s var(--easeSpring);
  }

  .friend-scores:hover .popover {
    opacity: 1;
    pointer-events: auto;
    transform: none;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) 70px 30px;
    align-items: center;
    gap: var(--space2);
    font-size: var(--fontSizeSm);
  }

  img {
    border: var(--outlineThin);
    border-radius: 50%;
    object-fit: cover;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    font-weight: 800;
  }

  .name-text {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .bar {
    height: 8px;
    overflow: hidden;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorSunken);
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--colorStar);
  }

  .score {
    font-family: var(--fontTitle);
    font-weight: 400;
    text-align: right;
  }
</style>
