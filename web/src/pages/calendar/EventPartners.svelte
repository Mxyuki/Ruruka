<script lang="ts">
  import Icon from '../../components/Icon.svelte';
  import { forbiddenNameCharacters } from '../../lib/groupWatchNote';

  interface Props {
    /** Written like the AniList note: « @Léa » for an AniList member, « Maman » otherwise. */
    partners: string[];
  }

  let { partners = $bindable() }: Props = $props();

  const maxNameLength = 30;
  const maxPartners = 20;

  let newName = $state('');

  // <-- Un « @ » au début désigne un membre AniList, comme dans la note ; il ne peut pas apparaître ailleurs -->
  const typedName = $derived(newName.trim());
  const nameProblem = $derived.by(() => {
    const bare = typedName.replace(/^@/, '');
    if (!bare) return 'empty';
    if (forbiddenNameCharacters.test(bare) || bare.length > maxNameLength) return 'invalid';
    if (partners.some((name) => name.toLowerCase() === typedName.toLowerCase())) return 'known';
    return null;
  });

  function add() {
    if (nameProblem || partners.length >= maxPartners) return;
    partners = [...partners, typedName];
    newName = '';
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  }
</script>

<!-- Avec qui : repris de la note du group watch, modifiable ici -->
<div class="partners">
  {#each partners as name (name)}
    <span class="partner">
      {name}
      <button type="button" aria-label="Retirer {name}" onclick={() => (partners = partners.filter((other) => other !== name))}>
        <Icon name="close" size={10} />
      </button>
    </span>
  {/each}
  <input class="input" type="text" placeholder="@pseudo ou prénom" maxlength={maxNameLength + 1} bind:value={newName} onkeydown={onKeydown} />
  <button class="btn btn-ghost btn-sm" type="button" disabled={Boolean(nameProblem)} onclick={add}>Ajouter</button>
</div>
{#if nameProblem === 'invalid'}
  <p class="problem">Pas de point, de virgule ni de @ au milieu d’un nom, et {maxNameLength} caractères au plus.</p>
{/if}

<style>
  .partners {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
  }

  .partner {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px 3px 10px;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorBlond);
    font-size: var(--fontSizeSm);
    font-weight: 800;
  }

  .partner button {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    border-radius: 50%;
  }

  .partner button:hover {
    background: var(--colorStrawberry);
  }

  .input {
    width: 180px;
  }

  .problem {
    margin-top: var(--space1);
    color: var(--colorDanger);
    font-size: var(--fontSizeSm);
  }
</style>
