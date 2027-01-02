<script lang="ts">
  import { untrack } from 'svelte';
  import { fetchGenres } from '../../api/queries/search';
  import { listStatuses } from '../../api/types';
  import FilterCombobox from '../../components/FilterCombobox.svelte';
  import Icon from '../../components/Icon.svelte';
  import Modal from '../../components/Modal.svelte';
  import { formatEnum, formatListStatus, formatsByType, mediaStatuses, pluralize } from '../../lib/format';
  import { hasConditions, matchesRule, maxListNameLength, type ListRule } from '../../lib/listRules';
  import { listRules } from '../../state/listRules.svelte';
  import { mediaList } from '../../state/mediaList.svelte';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import RuleConditionChips from './RuleConditionChips.svelte';

  interface Props {
    /** The rule to start from; an empty list name creates a new list. */
    rule: ListRule;
    /** The rule already exists and is being changed. */
    isExisting: boolean;
    onclose: () => void;
  }

  let { rule, isExisting, onclose }: Props = $props();

  const exampleCount = 4;
  let draft = $state<ListRule>(untrack(() => $state.snapshot(rule)));
  let newName = $state('');
  let isSaving = $state(false);

  // <-- Une liste a une seule règle, et celle des group watch se remplit à part -->
  const freeLists = $derived(
    session
      .customListNames(draft.type)
      .filter((name) => name === rule.listName || !listRules.rulesFor(draft.type).some((other) => other.listName === name))
      .filter((name) => listRules.problemOf({ type: draft.type, listName: name }) === null),
  );
  const isNewList = $derived(!freeLists.includes(draft.listName));
  const listName = $derived(isNewList ? newName.trim() : draft.listName);
  const problem = $derived.by(() => {
    if (!listName) return 'Donne un nom à la nouvelle liste.';
    if (isNewList && session.customListNames(draft.type).includes(listName)) return 'Cette liste existe déjà et elle a sa propre règle.';
    return hasConditions(draft) ? null : 'Choisis au moins un critère : sans critère, toute ta liste y entrerait.';
  });
  const matching = $derived(hasConditions(draft) ? mediaList.list(draft.type).filter((entry) => matchesRule(draft, entry.media, entry.status)) : []);
  const examples = $derived(matching.slice(0, exampleCount).map((entry) => entry.media.title.userPreferred));

  const loadGenreGroups = async () => [{ category: '', names: await fetchGenres() }];
  const toggleGenre = (name: string) => (draft.genres = draft.genres.includes(name) ? draft.genres.filter((genre) => genre !== name) : [...draft.genres, name]);

  async function save() {
    if (problem) return;
    isSaving = true;
    try {
      await listRules.save(draft.type, [{ ...$state.snapshot(draft), listName }], isExisting ? rule : undefined);
      toasts.success(`La règle de « ${listName} » est enregistrée !`);
      onclose();
    } catch (error) {
      toasts.error(error, 'Impossible d’enregistrer cette règle');
    } finally {
      isSaving = false;
    }
  }
</script>

<Modal open title={isExisting ? 'Modifier la règle' : 'Nouvelle règle'} width="660px" {onclose}>
  <div class="conditions">
    <!-- La liste perso à remplir -->
    <div class="list-choice">
      <label>
        <span class="field-label">Liste perso</span>
        <select class="select" value={isNewList ? '' : draft.listName} onchange={(event) => (draft.listName = event.currentTarget.value)}>
          <option value="">Nouvelle liste…</option>
          {#each freeLists as name (name)}<option value={name}>{name}</option>{/each}
        </select>
      </label>
      {#if isNewList}
        <label class="new-name">
          <span class="field-label">Son nom sur AniList</span>
          <input class="input" type="text" maxlength={maxListNameLength} placeholder="Watching [TV]" bind:value={newName} />
        </label>
      {/if}
    </div>

    <p class="faint">Un dossier entre dans la liste s’il remplit chaque ligne. Dans une ligne, un seul des choix cochés suffit.</p>

    <RuleConditionChips label="Statut dans ma liste" options={listStatuses} picked={draft.statuses} nameOf={(status) => formatListStatus(status, draft.type)} onchange={(picked) => (draft.statuses = picked)} />
    <RuleConditionChips label={draft.type === 'ANIME' ? 'Diffusion' : 'Parution'} options={mediaStatuses} picked={draft.mediaStatuses} nameOf={formatEnum} onchange={(picked) => (draft.mediaStatuses = picked)} />
    <RuleConditionChips label="Format" options={formatsByType[draft.type]} picked={draft.formats} nameOf={formatEnum} onchange={(picked) => (draft.formats = picked)} />

    <div class="genres">
      <FilterCombobox label="Genres" loadGroups={loadGenreGroups} picked={draft.genres} onpick={toggleGenre} />
      {#each draft.genres as genre (genre)}
        <button class="chip" type="button" aria-label="Retirer {genre}" onclick={() => toggleGenre(genre)}>{genre} <Icon name="close" size={12} /></button>
      {/each}
    </div>

    <!-- Ce que la règle attraperait aujourd'hui -->
    <p class="preview" aria-live="polite">
      {#if problem}
        {problem}
      {:else if !mediaList.isLoaded(draft.type)}
        Ta liste se charge encore…
      {:else}
        <strong>{pluralize(matching.length, 'dossier')}</strong> de ta liste {matching.length === 1 ? 'y entre' : 'y entrent'} aujourd’hui{examples.length ? ` : ${examples.join(', ')}${matching.length > exampleCount ? '…' : '.'}` : '.'}
      {/if}
    </p>
  </div>

  {#snippet footer()}
    <button class="btn btn-ghost" type="button" disabled={isSaving} onclick={onclose}>Annuler</button>
    <button class="btn btn-primary" type="button" disabled={Boolean(problem) || isSaving} onclick={save}>
      {isSaving ? 'On note…' : isNewList ? 'Créer la liste et sa règle' : 'Enregistrer'}
    </button>
  {/snippet}
</Modal>

<style>
  .conditions {
    display: flex;
    flex-direction: column;
    gap: var(--space4);
  }

  .list-choice,
  .genres {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space3);
  }

  .list-choice label {
    flex: 1 1 220px;
  }

  .genres .chip {
    border: 0;
    background: var(--colorBlond);
    cursor: pointer;
  }

  .preview {
    padding: var(--space3);
    border: 2px dashed var(--colorLineStrong);
    border-radius: var(--radiusSmall);
    color: var(--textSoft);
  }
</style>
