<script lang="ts">
  import { untrack } from 'svelte';
  import { listStatuses, type MediaType } from '../../api/types';
  import FriendNameField from '../../components/FriendNameField.svelte';
  import Icon from '../../components/Icon.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import { formatListStatus, statusColor } from '../../lib/format';
  import type { FriendList, FriendLists } from './friendLists.svelte';

  interface Props {
    type: MediaType;
    friendLists: FriendLists;
  }

  let { type, friendLists }: Props = $props();

  // <-- Le champ ne s'ouvre qu'au déroulé : il charge la liste de tes suivis, inutile à chaque visite d'Explorer -->
  let isOpen = $state(untrack(() => friendLists.friends.length > 0));
  let name = $state('');
  const count = $derived(friendLists.friends.length);

  function add(picked: string) {
    friendLists.add(picked);
    name = '';
  }

  function describe(friend: FriendList): string {
    if (friend.isUnavailable) return 'liste introuvable ou privée';
    if (!friend.statuses) return 'on ouvre sa liste…';
    return `${friend.statuses.size} dans sa liste`;
  }
</script>

<!-- Séance entre amis : ne garder que ce que personne n'a commencé -->
<details class="friends" bind:open={isOpen}>
  <summary>
    <Icon name="users" size={16} />
    <span class="title">Séance entre amis</span>
    {#if count}<span class="count">{count} ami{count > 1 ? 's' : ''}</span>{/if}
    <Icon name="chevronDown" size={14} />
  </summary>

  {#if isOpen}
    <div class="body">
      <p class="hint">
        Ajoute les pseudos AniList de tes amis : Explorer ne garde que les {type === 'ANIME' ? 'anime' : 'manga'} qui sont, chez chacun d’eux, dans les cases cochées
        plus bas. Combine avec « Ma liste » pour viser ce que personne n’a vu.
      </p>

      <div class="add">
        <FriendNameField bind:value={name} onpick={(user) => add(user.name)} onenter={() => add(name)} />
        <button class="btn" type="button" disabled={!name.trim()} onclick={() => add(name)}><Icon name="plus" size={14} /> Ajouter</button>
      </div>

      {#if count}
        <ul class="people">
          {#each friendLists.friends as friend (friend.name)}
            <li class:is-unavailable={friend.isUnavailable}>
              <PartnerDot name={friend.name} avatarUrl={friend.avatarUrl} size={26} />
              <span class="name">{friend.name}</span>
              <span class="state">{describe(friend)}</span>
              <button class="remove" type="button" aria-label="Retirer {friend.name}" onclick={() => friendLists.remove(friend.name)}>
                <Icon name="close" size={10} />
              </button>
            </li>
          {/each}
        </ul>

        <div class="choices">
          <span class="field-label">Chez eux</span>
          {#each listStatuses as status (status)}
            <button class="chip" class:is-active={friendLists.choices.includes(status)} type="button" onclick={() => friendLists.toggleChoice(status)}>
              <span class="dot" style:background={statusColor(status)}></span>
              {formatListStatus(status, type)}
            </button>
          {/each}
          <button class="chip" class:is-active={friendLists.choices.includes('NONE')} type="button" onclick={() => friendLists.toggleChoice('NONE')}>
            Pas dans leur liste
          </button>
        </div>
      {/if}
    </div>
  {/if}
</details>

<style>
  .friends {
    margin-bottom: var(--space5);
    border: var(--outline);
    border-radius: var(--radiusSmall);
    background: var(--colorPaper);
    box-shadow: var(--stickerShadow);
  }

  summary {
    display: flex;
    align-items: center;
    gap: var(--space2);
    padding: var(--space2) var(--space4);
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .title {
    font-weight: 800;
  }

  .count {
    padding: 0 var(--space2);
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorStar);
    font-family: var(--fontFile);
    font-size: var(--fontSizeXs);
  }

  summary > :global(svg:last-child) {
    margin-left: auto;
    transition: transform var(--transitionFast);
  }

  .friends[open] summary > :global(svg:last-child) {
    transform: rotate(180deg);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space3);
    padding: 0 var(--space4) var(--space4);
  }

  .hint {
    color: var(--textFaint);
    font-size: var(--fontSizeSm);
  }

  .add {
    display: grid;
    grid-template-columns: minmax(0, 420px) auto;
    align-items: start;
    gap: var(--space2);
  }

  .people {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .people li {
    display: flex;
    align-items: center;
    gap: var(--space2);
    padding: 3px var(--space2) 3px 3px;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorMilk);
  }

  .people li.is-unavailable {
    border-style: dashed;
    opacity: 0.7;
  }

  .name {
    font-weight: 800;
  }

  .state {
    color: var(--textFaint);
    font-family: var(--fontHand);
  }

  .remove {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: var(--outlineThin);
    border-radius: 50%;
    background: var(--colorPaper);
    color: var(--textMain);
    cursor: pointer;
  }

  .remove:hover {
    background: var(--colorStrawberry);
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
  }

  .choices .field-label {
    margin: 0 var(--space1) 0 0;
  }

  .chip {
    border: 0;
    cursor: pointer;
    font-size: var(--fontSizeXs);
  }

  .dot {
    width: 8px;
    height: 8px;
    border: var(--outlineThin);
    border-radius: 50%;
  }
</style>
