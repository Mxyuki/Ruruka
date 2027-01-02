<script lang="ts">
  import { maxListNameLength } from '../../lib/listRules';
  import { session } from '../../state/session.svelte';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';

  interface Props {
    /** Shown inline in the page header once a list is chosen. */
    isCompact?: boolean;
  }

  let { isCompact = false }: Props = $props();

  let newName = $state('');
  let isSaving = $state(false);

  const names = $derived(session.customListNames('ANIME'));

  async function run(task: () => Promise<void>, context: string) {
    isSaving = true;
    try {
      await task();
    } catch (error) {
      toasts.error(error, context);
    } finally {
      isSaving = false;
    }
  }

  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    const name = event.currentTarget.value;
    void run(() => sharedWatches.chooseList(name), 'Impossible de choisir cette liste');
  }

  // <-- Une nouvelle liste perso est créée sur AniList puis associée tout de suite -->
  function create() {
    const name = newName.trim().slice(0, maxListNameLength);
    if (!name) return;
    void run(async () => {
      if (!names.includes(name)) await session.addCustomLists('ANIME', [name]);
      await sharedWatches.chooseList(name);
      newName = '';
      toasts.success(`La liste « ${name} » rassemble maintenant tes group watch.`);
    }, 'Impossible de créer la liste');
  }
</script>

{#if isCompact}
  <label class="compact">
    <span class="field-label">Liste</span>
    <select class="select" value={sharedWatches.listName} disabled={isSaving} onchange={choose}>
      {#each names as name (name)}<option value={name}>{name}</option>{/each}
    </select>
  </label>
{:else}
  <!-- Premier pas : choisir la liste perso dont les anime sont des group watch -->
  <section class="chooser card">
    <h2 class="note-label">Quelle liste perso rassemble tes group watch ?</h2>
    <p class="muted">Chaque anime de cette liste AniList devient un group watch. Tu pourras ensuite noter avec qui tu l’as regardé.</p>
    {#if names.length}
      <select class="select" value="" disabled={isSaving} onchange={choose}>
        <option value="" disabled>Choisir une liste…</option>
        {#each names as name (name)}<option value={name}>{name}</option>{/each}
      </select>
    {/if}
    <form class="create" onsubmit={(event) => { event.preventDefault(); create(); }}>
      <input class="input" placeholder="Ou créer une liste, par exemple « Group watch »" maxlength={maxListNameLength} bind:value={newName} />
      <button class="btn btn-secondary" type="submit" disabled={isSaving || !newName.trim()}>Créer</button>
    </form>
  </section>
{/if}

<style>
  .compact {
    display: flex;
    align-items: center;
    gap: var(--space2);
  }

  .compact .field-label {
    margin: 0;
  }

  .chooser {
    display: flex;
    flex-direction: column;
    gap: var(--space3);
    max-width: 620px;
    padding: var(--space5);
  }

  .create {
    display: flex;
    gap: var(--space2);
  }

  .create .input {
    flex: 1;
  }
</style>
