<script lang="ts">
  import { untrack } from 'svelte';
  import type { MediaType } from '../../api/types';
  import Icon from '../../components/Icon.svelte';
  import Toggle from '../../components/Toggle.svelte';
  import type { SettingsPatch } from '../../lib/bridge';
  import type { ListRule, StatusListDisplay } from '../../lib/listRules';
  import { listFilingPath } from '../../lib/routes';
  import { listRules } from '../../state/listRules.svelte';
  import { mediaList } from '../../state/mediaList.svelte';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import ListPresetsDialog from './ListPresetsDialog.svelte';
  import ListRuleEditor from './ListRuleEditor.svelte';
  import ListRuleRow from './ListRuleRow.svelte';

  interface Props {
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { update }: Props = $props();

  const typeLabels: [MediaType, string][] = [['ANIME', 'Anime'], ['MANGA', 'Manga']];
  const displays: [StatusListDisplay, string, string][] = [
    ['keep', 'Ne rien changer', 'Ruruka range tes listes perso et laisse les listes de statut comme elles sont.'],
    ['hide', 'Les remplacer par mes listes', 'Un dossier rangé par une règle ne s’affiche plus que dans tes listes perso. Ceux sans règle restent dans leur liste de statut.'],
    ['show', 'Garder les deux', 'Un dossier s’affiche dans sa liste de statut et dans tes listes perso, même si tu l’avais caché.'],
  ];

  let type = $state<MediaType>('ANIME');
  let isPresetsOpen = $state(false);
  let editing = $state<{ rule: ListRule; isExisting: boolean } | null>(null);

  const rules = $derived(listRules.rulesFor(type));
  const unruledLists = $derived(session.customListNames(type).filter((name) => !rules.some((rule) => rule.listName === name)));
  const displayNote = $derived(displays.find(([value]) => value === listRules.display)?.[2]);

  // <-- La liste sert à compter ce que chaque règle attrape -->
  $effect(() => {
    const wanted = type;
    untrack(() => mediaList.load(wanted).catch((error: unknown) => toasts.error(error, 'Impossible de charger ta liste')));
  });

  const createFor = (listName: string) =>
    (editing = { rule: { type, listName, statuses: [], mediaStatuses: [], formats: [], genres: [] }, isExisting: false });

  async function setEnabled(isEnabled: boolean) {
    try {
      await listRules.setEnabled(isEnabled);
    } catch (error) {
      toasts.error(error, 'Impossible de changer ce réglage');
    }
  }

  async function remove(rule: ListRule) {
    try {
      await listRules.remove(rule);
      toasts.success(`« ${rule.listName} » n’a plus de règle. La liste et son contenu restent sur AniList.`);
    } catch (error) {
      toasts.error(error, 'Impossible de retirer cette règle');
    }
  }
</script>

<section class="card settings-card">
  <h2 class="note-label">Des listes perso qui se rangent seules</h2>
  <p class="settings-hint">
    Donne une règle à une liste perso d’AniList, comme « En cours et en diffusion ». Dès que tu finis un épisode, que tu modifies un dossier
    ou que sa diffusion commence ou se termine, Ruruka le met dans la bonne liste. Les listes sans règle ne bougent jamais.
  </p>
  <Toggle checked={listRules.isEnabled} label="Ranger ma liste avec mes règles" onchange={setEnabled} />
  {#if listRules.isPausedHere}
    <p class="faint">Coupé sur ce compte AniList : tes règles sont gardées, réactive-les quand tu veux.</p>
  {/if}
  {#if listRules.isEnabled}
    <p class="check">
      <a class="btn btn-secondary btn-sm" href="#{listFilingPath}"><Icon name="archive" size={14} /> Vérifier toute ma liste</a>
      <span class="faint">L’onglet « Rangement » est maintenant dans la barre de gauche.</span>
    </p>
  {/if}
</section>

<!-- Ce que deviennent Watching, Planning… sur AniList -->
<section class="card settings-card">
  <h2 class="note-label">Watching, Planning, Completed…</h2>
  <p class="settings-hint">
    Un dossier garde toujours un statut sur AniList. Mais AniList sait le cacher de sa liste de statut : tes listes perso prennent alors toute la place.
  </p>
  <div class="settings-choices">
    {#each displays as [value, label] (value)}
      <button class="chip" class:is-active={listRules.display === value} type="button" aria-pressed={listRules.display === value} onclick={() => update({ statusListDisplay: value })}>
        {label}
      </button>
    {/each}
  </div>
  <p class="faint display-note">{displayNote}</p>
</section>

<section class="card settings-card">
  <div class="rules-header">
    <h2 class="note-label">Mes règles</h2>
    <div class="settings-choices">
      {#each typeLabels as [value, label] (value)}
        <button class="chip" class:is-active={type === value} type="button" aria-pressed={type === value} onclick={() => (type = value)}>{label}</button>
      {/each}
    </div>
  </div>

  {#if rules.length}
    <ul>
      {#each rules as rule (rule.listName)}
        <ListRuleRow {rule} onedit={() => (editing = { rule, isExisting: true })} onremove={() => remove(rule)} />
      {/each}
    </ul>
  {:else}
    <p class="muted">Aucune règle pour l’instant. Les modèles te font un classement complet en deux clics.</p>
  {/if}

  <div class="actions">
    <button class="btn" class:btn-primary={!rules.length} type="button" onclick={() => (isPresetsOpen = true)}>Partir des modèles</button>
    <button class="btn" type="button" onclick={() => createFor('')}><Icon name="plus" size={14} /> Nouvelle règle</button>
  </div>

  {#if unruledLists.length}
    <h3 class="settings-subtitle">Listes sans règle, que Ruruka ne touche pas</h3>
    <div class="settings-choices">
      {#each unruledLists as name (name)}
        {#if listRules.problemOf({ type, listName: name }) === 'groupWatchList'}
          <span class="chip" title="Elle se remplit depuis la page Group watch">{name}</span>
        {:else}
          <button class="chip" type="button" title="Lui donner une règle" onclick={() => createFor(name)}>{name} <Icon name="plus" size={12} /></button>
        {/if}
      {/each}
    </div>
  {/if}
</section>

{#if editing}
  <ListRuleEditor rule={editing.rule} isExisting={editing.isExisting} onclose={() => (editing = null)} />
{/if}
{#if isPresetsOpen}
  <ListPresetsDialog {type} onclose={() => (isPresetsOpen = false)} />
{/if}

<style>
  .check {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space3);
    margin-top: var(--space4);
  }

  .display-note {
    margin-top: var(--space3);
    font-size: var(--fontSizeSm);
  }

  .rules-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space2);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
    margin-top: var(--space4);
  }
</style>
