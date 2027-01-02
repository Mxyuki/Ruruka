<script lang="ts">
  import { untrack } from 'svelte';
  import type { MediaType } from '../../api/types';
  import BulkProgressBar from '../../components/BulkProgressBar.svelte';
  import { bulkPaceNote, formatBulkTime } from '../../components/bulkTime';
  import EmptyState from '../../components/EmptyState.svelte';
  import Icon from '../../components/Icon.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import PageHeader from '../../components/PageHeader.svelte';
  import { pluralize } from '../../lib/format';
  import { matchesRule, type FilingIssue } from '../../lib/listRules';
  import { listRulesPath } from '../../lib/routes';
  import { filingRequestCount, listFiling } from '../../state/listFiling.svelte';
  import { listRules } from '../../state/listRules.svelte';
  import { mediaList } from '../../state/mediaList.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import { groupIssues } from './filingGroups';
  import FilingGroupSection from './FilingGroupSection.svelte';

  const typeLabels: [MediaType, string][] = [['ANIME', 'Anime'], ['MANGA', 'Manga']];
  let type = $state<MediaType>('ANIME');
  let isReloading = $state(false);

  const rules = $derived(listRules.activeRules(type));
  const issues = $derived(listFiling.issues(type));
  const groups = $derived(groupIssues(issues, rules));
  const requestCount = $derived(filingRequestCount(issues));
  const tidyLists = $derived(rules.map((rule) => rule.listName).filter((name) => !issues.some((issue) => issue.leaves.includes(name) || issue.joins.includes(name))));
  const uncoveredCount = $derived(mediaList.list(type).filter((entry) => !rules.some((rule) => matchesRule(rule, entry.media, entry.status))).length);

  async function load(wanted: MediaType, force: boolean) {
    isReloading = force;
    try {
      await mediaList.load(wanted, force);
    } catch (error) {
      toasts.error(error, 'Impossible de charger ta liste');
    } finally {
      isReloading = false;
    }
  }

  $effect(() => {
    const wanted = type;
    untrack(() => void load(wanted, false));
  });

  async function fix(wrong: FilingIssue[]) {
    try {
      const fixedCount = await listFiling.fixAll(wrong);
      if (fixedCount) toasts.success(`${pluralize(fixedCount, 'dossier')} ${fixedCount === 1 ? 'a retrouvé sa place' : 'ont retrouvé leur place'} !`);
    } catch (error) {
      toasts.error(error, 'Le rangement s’est arrêté');
    }
  }
</script>

<div class="page">
  <PageHeader title="Rangement" note="Chaque dossier dans la bonne liste, selon tes règles">
    {#snippet actions()}
      <button class="btn btn-sm" type="button" title="Relit ta liste sur AniList, pour voir ce qui a fini sa diffusion" disabled={isReloading || listFiling.progress !== null} onclick={() => load(type, true)}>
        <Icon name="refresh" size={14} /> {isReloading ? 'On relit…' : 'Relire ma liste'}
      </button>
      <a class="btn btn-sm" href="#{listRulesPath}"><Icon name="settings" size={14} /> Mes règles</a>
    {/snippet}
  </PageHeader>

  <div class="types">
    {#each typeLabels as [value, label] (value)}
      <button class="chip" class:is-active={type === value} type="button" aria-pressed={type === value} onclick={() => (type = value)}>
        {label} {#if listFiling.issues(value).length}<span class="count">{listFiling.issues(value).length}</span>{/if}
      </button>
    {/each}
  </div>

  {#if !rules.length}
    <EmptyState
      title={listRules.isEnabled ? 'Aucune règle ici' : 'Le rangement est coupé'}
      message={listRules.isEnabled ? 'Donne une règle à une liste perso et je vérifierai tout.' : 'Active « Ranger ma liste avec mes règles » dans les réglages.'}
    >
      <a class="btn btn-primary btn-sm" href="#{listRulesPath}">Ouvrir les réglages</a>
    </EmptyState>
  {:else if !mediaList.isLoaded(type)}
    <LoadingState />
  {:else}
    <!-- Tout corriger d'un coup, avec le temps que ça prendra -->
    {#if listFiling.progress}
      <section class="card summary">
        <div class="grow"><BulkProgressBar progress={listFiling.progress} unit="dossier" doneLabel="rangés" /></div>
        <button class="btn" type="button" onclick={() => listFiling.stop()}>Arrêter</button>
      </section>
    {:else if issues.length}
      <section class="card summary">
        <div class="grow">
          <p><strong>{pluralize(issues.length, 'dossier')}</strong> à ranger · {formatBulkTime(requestCount)}</p>
          <p class="faint">{bulkPaceNote('dossier déplacé')} Tu peux continuer à te servir de Ruruka pendant ce temps.</p>
        </div>
        <button class="btn btn-primary" type="button" onclick={() => fix(issues)}>Tout corriger</button>
      </section>
    {:else}
      <EmptyState title="Tout est en ordre !" message="Chaque dossier est dans la liste que tes règles lui donnent." />
    {/if}

    {#each groups as group (group.key)}
      <FilingGroupSection {group} onfix={() => fix(group.issues)} />
    {/each}

    <!-- Ce qui n'a pas besoin d'aide -->
    <div class="footnotes faint">
      {#if issues.length && tidyLists.length}<p>Déjà en ordre : {tidyLists.join(', ')}.</p>{/if}
      {#if uncoveredCount}
        <p>{pluralize(uncoveredCount, 'dossier')} ne {uncoveredCount === 1 ? 'correspond' : 'correspondent'} à aucune règle et {uncoveredCount === 1 ? 'reste' : 'restent'} dans {uncoveredCount === 1 ? 'sa liste' : 'leurs listes'} de statut.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .types {
    display: flex;
    gap: var(--space2);
    margin-bottom: var(--space4);
  }

  .types .chip {
    border: 0;
    cursor: pointer;
  }

  .count {
    color: var(--textFaint);
    font-size: var(--fontSizeXs);
  }

  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space4);
    max-width: 860px;
    padding: var(--space4) var(--space5);
  }

  .summary .faint {
    font-size: var(--fontSizeSm);
  }

  .grow {
    flex: 1 1 320px;
  }

  .footnotes {
    margin-top: var(--space6);
    font-size: var(--fontSizeSm);
  }
</style>
