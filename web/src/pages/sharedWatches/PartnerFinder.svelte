<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchRelation, searchUsers, type SocialUser } from '../../api/queries/social';
  import Icon from '../../components/Icon.svelte';
  import { forbiddenNameCharacters, partnerKey, type Partner } from '../../lib/groupWatchNote';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import type { PersonChoice } from './watchList';

  interface Props {
    chosen: Partner[];
    /** People already noted on the viewer's group watches, the most frequent first. */
    known: PersonChoice[];
    onadd: (partner: Partner, avatarUrl: string | null, userId?: number) => void;
  }

  let { chosen, known, onadd }: Props = $props();

  const searchDelayMs = 400;
  const maxNameLength = 30;
  const maxFollowingShown = 60;
  const maxKnownShown = 12;

  let query = $state('');
  let isOffAniList = $state(false);
  let isSearchingEveryone = $state(false);
  let following = $state<SocialUser[]>([]);
  let found = $state<SocialUser[]>([]);
  let isSearching = $state(false);

  const chosenKeys = $derived(new Set(chosen.map(partnerKey)));
  const words = $derived(query.trim().toLowerCase());
  const knownKeys = $derived(new Set(known.map((person) => person.key)));
  const shownKnown = $derived(known.filter((person) => person.partner.name.toLowerCase().includes(words)).slice(0, maxKnownShown));
  // <-- Les habitués sont déjà proposés au-dessus : la liste des suivis ne les répète pas -->
  const shownFollowing = $derived(
    following.filter((user) => user.name.toLowerCase().includes(words) && !knownKeys.has(`@${user.name.toLowerCase()}`)).slice(0, maxFollowingShown),
  );
  const followingIds = $derived(new Set(following.map((user) => user.id)));
  const offlineName = $derived(query.trim());
  const offlineProblem = $derived.by(() => {
    if (!offlineName) return 'Écris son prénom ou son surnom.';
    if (forbiddenNameCharacters.test(offlineName)) return 'Un nom ne peut pas contenir de point, de virgule ni de @.';
    if (offlineName.length > maxNameLength) return `${maxNameLength} caractères au plus.`;
    return null;
  });

  onMount(async () => {
    const viewerId = session.viewer?.id;
    if (!viewerId) return;
    try {
      following = await fetchRelation(viewerId, 'following');
    } catch (error) {
      toasts.error(error, 'Impossible de charger les personnes que tu suis');
    }
  });

  // <-- La recherche sur tout AniList est à cocher et attend une pause dans la frappe, pour ménager la limite de requêtes -->
  $effect(() => {
    const search = words;
    if (isOffAniList || !isSearchingEveryone || search.length < 2) {
      found = [];
      return;
    }
    const timer = setTimeout(async () => {
      isSearching = true;
      try {
        const users = await searchUsers(search);
        if (search === words) found = users.filter((user) => !followingIds.has(user.id));
      } catch (error) {
        toasts.error(error, 'Impossible de chercher sur AniList');
      } finally {
        isSearching = false;
      }
    }, searchDelayMs);
    return () => clearTimeout(timer);
  });

  const emptyMessage = $derived.by(() => {
    if (!isSearchingEveryone) return 'Personne de ce nom dans tes suivis. Coche « hors de mes suivis » pour chercher sur tout AniList.';
    return words.length < 2 ? 'Tape au moins deux lettres pour chercher sur AniList.' : 'Personne de ce nom.';
  });

  function addUser(user: SocialUser) {
    onadd({ name: user.name, isOnAniList: true }, user.avatar.medium, user.id);
  }

  function addOffline() {
    if (offlineProblem) return;
    onadd({ name: offlineName, isOnAniList: false }, null);
    query = '';
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (isOffAniList) addOffline();
    else if (shownKnown[0]) onadd(shownKnown[0].partner, shownKnown[0].avatarUrl);
    else if (shownFollowing[0] ?? found[0]) addUser((shownFollowing[0] ?? found[0])!);
  }
</script>

{#snippet userRow(user: SocialUser)}
  {@const isChosen = chosenKeys.has(`@${user.name.toLowerCase()}`)}
  <li>
    <button class="person" class:is-chosen={isChosen} type="button" disabled={isChosen} onclick={() => addUser(user)}>
      <img src={user.avatar.medium} alt="" loading="lazy" />
      <span>{user.name}</span>
      <Icon name={isChosen ? 'check' : 'plus'} size={13} />
    </button>
  </li>
{/snippet}

<!-- Recherche d'un participant : suivis d'abord, puis tout AniList, ou un nom libre -->
<div class="finder">
  <input class="input" type="search" placeholder={isOffAniList ? 'Son prénom ou surnom' : 'Pseudo AniList…'} bind:value={query} onkeydown={onKeydown} />
  <div class="options">
    <label class="option">
      <input type="checkbox" bind:checked={isSearchingEveryone} disabled={isOffAniList} />
      Chercher aussi hors de mes suivis
    </label>
    <label class="option">
      <input type="checkbox" bind:checked={isOffAniList} />
      Cette personne n’est pas sur AniList
    </label>
  </div>

  {#if shownKnown.length}
    <!-- Les complices habituels, les plus fréquents d'abord -->
    <div class="known">
      <h3 class="field-label">Déjà en group watch avec toi</h3>
      <ul>
        {#each shownKnown as person (person.key)}
          {@const isChosen = chosenKeys.has(person.key)}
          <li>
            <button class="person" class:is-chosen={isChosen} type="button" disabled={isChosen} onclick={() => onadd(person.partner, person.avatarUrl)}>
              <PartnerDot name={person.partner.name} avatarUrl={person.avatarUrl} size={26} />
              <span>{person.partner.isOnAniList ? person.partner.name : `${person.partner.name} (hors AniList)`}</span>
              <small class="faint">×{person.count}</small>
              <Icon name={isChosen ? 'check' : 'plus'} size={13} />
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if isOffAniList}
    <div class="offline">
      <button class="btn btn-secondary btn-sm" type="button" disabled={Boolean(offlineProblem)} onclick={addOffline}>
        <Icon name="plus" size={13} /> Ajouter {offlineName || '…'}
      </button>
      {#if offlineProblem && offlineName}<span class="faint problem">{offlineProblem}</span>{/if}
    </div>
  {:else}
    <div class="results">
      {#if shownFollowing.length}
        <h3 class="field-label">Tes suivis</h3>
        <ul>
          {#each shownFollowing as user (user.id)}{@render userRow(user)}{/each}
        </ul>
      {/if}
      {#if found.length}
        <h3 class="field-label">Sur AniList</h3>
        <ul>
          {#each found as user (user.id)}{@render userRow(user)}{/each}
        </ul>
      {:else if isSearching}
        <p class="faint note">On cherche sur AniList…</p>
      {:else if !shownFollowing.length && !shownKnown.length}
        <p class="faint note">{emptyMessage}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .finder {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2) var(--space4);
  }

  .option {
    display: inline-flex;
    align-items: center;
    gap: var(--space2);
    font-size: var(--fontSizeSm);
    font-weight: 700;
  }

  .offline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space3);
  }

  .results {
    max-height: 300px;
    overflow-y: auto;
  }

  .person small {
    font-family: var(--fontFile);
    font-size: var(--fontSizeXs);
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: var(--space1);
    margin: 0 0 var(--space3);
    padding: 0;
    list-style: none;
  }

  .person {
    display: flex;
    align-items: center;
    gap: var(--space2);
    width: 100%;
    padding: 4px var(--space2);
    border-radius: var(--radiusSmall);
    font-size: var(--fontSizeSm);
    font-weight: 700;
    text-align: left;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .person:hover:not(:disabled) {
    background: var(--colorMauveSoft);
  }

  .person.is-chosen {
    color: var(--textFaint);
  }

  .person img {
    width: 26px;
    height: 26px;
    border: var(--outlineThin);
    border-radius: 50%;
    object-fit: cover;
  }

  .person span {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .note,
  .problem {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
