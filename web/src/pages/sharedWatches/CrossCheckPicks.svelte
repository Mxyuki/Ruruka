<script lang="ts">
  import { formatListStatus } from '../../lib/format';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import type { CrossCheckFind, CrossCheckSituation } from './crossCheck';

  interface Props {
    finds: CrossCheckFind[];
    friendName: string;
    pickedIds: number[];
  }

  let { finds, friendName, pickedIds = $bindable() }: Props = $props();

  const situationOrder: CrossCheckSituation[] = ['friendMissing', 'outsideGroupWatch', 'notInList', 'othersMissing'];
  const situationTitles = $derived<Record<CrossCheckSituation, string>>({
    friendMissing: `${friendName} n’est pas noté·e chez toi`,
    outsideGroupWatch: `Dans ta liste, mais pas dans « ${sharedWatches.listName} »`,
    notInList: 'Pas encore dans ta liste',
    othersMissing: `${friendName} est déjà noté·e, d’autres complices manquent`,
  });
  const groups = $derived(situationOrder.map((situation) => ({ situation, finds: finds.filter((find) => find.situation === situation) })).filter((group) => group.finds.length));

  function toggle(mediaId: number) {
    pickedIds = pickedIds.includes(mediaId) ? pickedIds.filter((id) => id !== mediaId) : [...pickedIds, mediaId];
  }

  function toggleGroup(groupFinds: CrossCheckFind[], isPicked: boolean) {
    const ids = groupFinds.map((find) => find.media.id);
    pickedIds = isPicked ? [...new Set([...pickedIds, ...ids])] : pickedIds.filter((id) => !ids.includes(id));
  }
</script>

<!-- Anime où le carnet de l'ami te nomme -->
<div class="picks">
  {#each groups as group (group.situation)}
    {@const isAllPicked = group.finds.every((find) => pickedIds.includes(find.media.id))}
    <section>
      <header>
        <h3 class="field-label">{situationTitles[group.situation]} <span class="faint">{group.finds.length}</span></h3>
        <button class="btn btn-ghost btn-sm" type="button" onclick={() => toggleGroup(group.finds, !isAllPicked)}>
          {isAllPicked ? 'Tout décocher' : 'Tout cocher'}
        </button>
      </header>
      <ul>
        {#each group.finds as find (find.media.id)}
          <li>
            <label>
              <input type="checkbox" checked={pickedIds.includes(find.media.id)} onchange={() => toggle(find.media.id)} />
              <img src={find.media.coverImage.medium} alt="" loading="lazy" />
              <span class="title">{find.media.title.userPreferred}</span>
              {#if find.situation === 'notInList'}
                <span class="faint detail">ajouté en {formatListStatus(find.friendStatus).toLowerCase()}</span>
              {:else if find.missingOthers.length}
                <span class="faint detail">+ {find.missingOthers.map((partner) => partner.name).join(', ')}</span>
              {/if}
            </label>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .picks {
    display: flex;
    flex-direction: column;
    gap: var(--space3);
    max-height: 380px;
    overflow-y: auto;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space2);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    content-visibility: auto;
    contain-intrinsic-size: auto 40px;
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space2);
    padding: 3px var(--space2);
    border-radius: var(--radiusSmall);
    cursor: pointer;
  }

  label:hover {
    background: var(--colorMauveSoft);
  }

  img {
    width: 24px;
    height: 34px;
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    object-fit: cover;
  }

  .title {
    flex: 1;
    overflow: hidden;
    font-size: var(--fontSizeSm);
    font-weight: 700;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .detail {
    flex-shrink: 0;
    max-width: 40%;
    overflow: hidden;
    font-size: var(--fontSizeXs);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
