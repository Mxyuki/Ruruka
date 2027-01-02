<script lang="ts">
  import { untrack } from 'svelte';
  import type { MediaType } from '../../api/types';
  import Modal from '../../components/Modal.svelte';
  import { listRulePresets } from '../../lib/listRulePresets';
  import { describeRule, maxListNameLength, type ListRule } from '../../lib/listRules';
  import { listRules } from '../../state/listRules.svelte';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';

  interface Props {
    type: MediaType;
    onclose: () => void;
  }

  interface PresetRow {
    rule: ListRule;
    name: string;
    isPicked: boolean;
  }

  let { type, onclose }: Props = $props();

  // <-- « 𝑊𝑎𝑡𝑐ℎ𝑖𝑛𝑔 [𝐴𝑖𝑟𝑖𝑛𝑔] » en lettres décorées est la même liste que « Watching [Airing] » -->
  const plainName = (name: string) => name.normalize('NFKC').trim().toLowerCase();

  // <-- Les listes déjà sur AniList reprennent leur vrai nom ; celles qui ont déjà une règle ne sont plus proposées -->
  const groups = $state(untrack(() => {
    const existing = session.customListNames(type);
    const ruled = new Set(listRules.rulesFor(type).map((rule) => plainName(rule.listName)));
    return listRulePresets(type)
      .map((preset) => ({
        ...preset,
        rows: preset.rules
          .filter((rule) => !ruled.has(plainName(rule.listName)))
          .map((rule): PresetRow => ({
            rule,
            name: existing.find((name) => plainName(name) === plainName(rule.listName)) ?? rule.listName,
            isPicked: preset.isSuggested,
          })),
      }))
      .filter((preset) => preset.rows.length);
  }));
  let isSaving = $state(false);

  const picked = $derived(groups.flatMap((group) => group.rows).filter((row) => row.isPicked));
  const names = $derived(picked.map((row) => row.name.trim()));
  const newCount = $derived(names.filter((name) => !session.customListNames(type).includes(name)).length);
  const problem = $derived.by(() => {
    if (names.some((name) => !name)) return 'Chaque liste cochée a besoin d’un nom.';
    if (new Set(names).size !== names.length) return 'Deux listes cochées portent le même nom.';
    const taken = names.find((name) => listRules.rulesFor(type).some((rule) => rule.listName === name));
    return taken ? `« ${taken} » a déjà une règle.` : null;
  });

  async function apply() {
    isSaving = true;
    try {
      await listRules.save(type, picked.map(({ rule, name }) => ({ ...$state.snapshot(rule), listName: name.trim() })));
      toasts.success(`${picked.length} règle${picked.length > 1 ? 's' : ''} en place !`);
      onclose();
    } catch (error) {
      toasts.error(error, 'Impossible de créer ces listes');
    } finally {
      isSaving = false;
    }
  }
</script>

<Modal open title="Partir des modèles" width="680px" {onclose}>
  <p class="lead">Coche les listes qui te plaisent et renomme-les si tu veux. Celles qui n’existent pas encore seront créées sur AniList.</p>
  {#each groups as group (group.title)}
    <section>
      <h3 class="note-label">{group.title}</h3>
      <p class="settings-hint">{group.note}</p>
      {#each group.rows as row (row.rule.listName)}
        <div class="row" class:is-off={!row.isPicked}>
          <input type="checkbox" aria-label="Créer {row.name}" bind:checked={row.isPicked} />
          <input class="input" type="text" aria-label="Nom de la liste" maxlength={maxListNameLength} disabled={!row.isPicked} bind:value={row.name} />
          <span class="faint">{describeRule(row.rule)}</span>
        </div>
      {/each}
    </section>
  {:else}
    <p class="muted">Tous les modèles ont déjà leur règle. Il te reste « Nouvelle règle » pour inventer les tiennes !</p>
  {/each}

  {#snippet footer()}
    <span class="faint count">
      {#if problem}{problem}{:else if newCount}{newCount} à créer sur AniList{/if}
    </span>
    <button class="btn btn-ghost" type="button" disabled={isSaving} onclick={onclose}>Annuler</button>
    <button class="btn btn-primary" type="button" disabled={!picked.length || Boolean(problem) || isSaving} onclick={apply}>
      {isSaving ? 'On étiquette…' : `Mettre en place (${picked.length})`}
    </button>
  {/snippet}
</Modal>

<style>
  .lead {
    margin-bottom: var(--space4);
  }

  section {
    margin-bottom: var(--space4);
  }

  .row {
    display: grid;
    grid-template-columns: auto 220px minmax(0, 1fr);
    align-items: center;
    gap: var(--space3);
    padding: var(--space1) 0;
    font-size: var(--fontSizeSm);
  }

  .row .input {
    padding: 4px 10px;
  }

  .row.is-off {
    opacity: 0.6;
  }

  .count {
    flex: 1;
    align-self: center;
  }
</style>
