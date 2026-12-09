<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchRelation, type SocialUser } from '../../api/queries/social';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import PartnerDot from './PartnerDot.svelte';

  interface Props {
    value: string;
    placeholder?: string;
    /** A followed member was picked: their exact AniList name. */
    onpick?: (user: SocialUser) => void;
    onenter?: () => void;
  }

  let { value = $bindable(), placeholder = 'Son pseudo AniList', onpick, onenter }: Props = $props();

  const maxShown = 8;

  let following = $state<SocialUser[]>([]);
  let isLoading = $state(true);

  const words = $derived(value.trim().toLowerCase());
  const exactMatch = $derived(following.find((user) => user.name.toLowerCase() === words));
  const shown = $derived(words && !exactMatch ? following.filter((user) => user.name.toLowerCase().includes(words)).slice(0, maxShown) : []);

  // <-- Tes suivis servent à viser la bonne personne : une seule liste, gardée en mémoire quelques minutes -->
  onMount(async () => {
    const viewerId = session.viewer?.id;
    try {
      if (viewerId) following = await fetchRelation(viewerId, 'following');
    } catch (error) {
      toasts.error(error, 'Impossible de charger les personnes que tu suis');
    } finally {
      isLoading = false;
    }
  });

  function pick(user: SocialUser) {
    value = user.name;
    onpick?.(user);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (shown.length === 1) pick(shown[0]!);
    else onenter?.();
  }
</script>

<!-- Pseudo, proposé parmi tes suivis -->
<div class="field">
  <input class="input" type="text" {placeholder} bind:value onkeydown={onKeydown} />
  {#if exactMatch}
    <p class="match"><PartnerDot name={exactMatch.name} avatarUrl={exactMatch.avatar.medium} size={24} /> @{exactMatch.name}, dans tes suivis</p>
  {:else if shown.length}
    <ul>
      {#each shown as user (user.id)}
        <li>
          <button type="button" onclick={() => pick(user)}>
            <img src={user.avatar.medium} alt="" loading="lazy" />
            {user.name}
          </button>
        </li>
      {/each}
    </ul>
  {:else if isLoading}
    <p class="faint note">On ouvre la liste de tes suivis…</p>
  {:else if words}
    <p class="faint note">Personne de ce nom dans tes suivis : vérifie l’orthographe de son pseudo.</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
  }

  .match {
    display: flex;
    align-items: center;
    gap: var(--space2);
    font-weight: 800;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: var(--space1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: flex;
    align-items: center;
    gap: var(--space2);
    width: 100%;
    padding: 4px var(--space2);
    overflow: hidden;
    border: 0;
    border-radius: var(--radiusSmall);
    background: none;
    font-size: var(--fontSizeSm);
    font-weight: 700;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  button:hover {
    background: var(--colorMauveSoft);
  }

  img {
    width: 24px;
    height: 24px;
    border: var(--outlineThin);
    border-radius: 50%;
    object-fit: cover;
  }

  .note {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
