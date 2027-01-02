<script lang="ts">
  import { fetchUserList } from '../../api/queries/list';
  import { listStatuses, type MediaSummary, type MediaType, type PublicListEntry } from '../../api/types';
  import EmptyState from '../../components/EmptyState.svelte';
  import Icon from '../../components/Icon.svelte';
  import ListEditor from '../../components/ListEditor.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import MediaCard from '../../components/MediaCard.svelte';
  import PageHeader from '../../components/PageHeader.svelte';
  import { formatListStatus, formatProgress, formatUserScore, statusColor } from '../../lib/format';
  import type { RouteParams } from '../../lib/router.svelte';
  import { userPath } from '../../lib/routes';
  import { normalizeForMatch } from '../../lib/titleMatch';
  import { listRules } from '../../state/listRules.svelte';
  import { mediaList, totalUnits } from '../../state/mediaList.svelte';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import ListRow from './ListRow.svelte';
  import ListTabs, { type ListTab, type ListTabKey } from './ListTabs.svelte';
  import { anySeason, isInSeasonRange, isSeasonRangeSet } from './seasonRange';
  import SeasonRangeFilter from './SeasonRangeFilter.svelte';

  type SortKey = 'updated' | 'title' | 'score' | 'progress';
  type ViewMode = 'rows' | 'grid';

  let { params }: { params: RouteParams } = $props();

  const type: MediaType = $derived(params.type === 'manga' ? 'MANGA' : 'ANIME');
  // <-- Sans nom dans l'adresse, c'est la liste du lecteur ; celle d'un autre est en lecture seule -->
  const isOwnList = $derived(!params.name || params.name === session.viewer?.name);
  let otherEntries = $state<PublicListEntry[] | null>(null);
  let pickedTab = $state<ListTabKey | null>(null);
  // <-- La recherche couvre tous les titres déjà chargés avec la liste (romaji, anglais, japonais, synonymes) : aucun appel en plus -->
  const searchableTitles = ({ media }: PublicListEntry) =>
    [media.title.userPreferred, media.title.romaji, media.title.english, media.title.native, ...media.synonyms].filter((title): title is string => Boolean(title));
  let filter = $state('');
  let sortKey = $state<SortKey>('updated');
  let viewMode = $state<ViewMode>('rows');
  let editing = $state<MediaSummary | null>(null);
  // <-- La saison de sortie arrive déjà avec la liste : filtrer par période ne coûte aucun appel -->
  let seasonRange = $state(anySeason);

  $effect(() => {
    if (isOwnList) {
      mediaList.load(type).catch((error) => toasts.error(error, 'Impossible de charger ta liste'));
      return;
    }
    let isCurrent = true;
    otherEntries = null;
    fetchUserList(params.name ?? '', type, session.scoreFormat)
      .then((entries) => {
        if (isCurrent) otherEntries = entries;
      })
      .catch((error) => toasts.error(error, 'Impossible de charger cette liste'));
    return () => {
      isCurrent = false;
    };
  });

  const isLoaded = $derived(isOwnList ? mediaList.isLoaded(type) : otherEntries !== null);
  const allEntries: PublicListEntry[] = $derived(isOwnList ? mediaList.list(type) : (otherEntries ?? []));
  const customLists = $derived(
    isOwnList ? session.customListNames(type) : (allEntries.find((entry) => entry.customLists)?.customLists?.map((list) => list.name) ?? []),
  );
  const typeLabel = $derived(type === 'ANIME' ? 'anime' : 'manga');
  const isInList = (entry: PublicListEntry, name: string) => Boolean(entry.customLists?.some((list) => list.name === name && list.enabled));
  // <-- Les compteurs des onglets suivent la période choisie ; l'en-tête garde le total du dossier -->
  const periodEntries = $derived(allEntries.filter((entry) => isInSeasonRange(entry.media, seasonRange)));

  // <-- Quand les listes perso remplacent celles d'AniList, elles passent devant, et un statut ne montre que ses dossiers non cachés -->
  const isStatusReplaced = $derived(isOwnList && listRules.display === 'hide' && listRules.activeRules(type).length > 0);
  const isInStatus = (entry: PublicListEntry, status: string) =>
    entry.status === status && !(isStatusReplaced && mediaList.entryFor(entry.mediaId)?.hiddenFromStatusLists);

  function matchesTab(entry: PublicListEntry, tab: ListTabKey): boolean {
    if (tab === 'ALL') return true;
    return tab.startsWith('list:') ? isInList(entry, tab.slice('list:'.length)) : isInStatus(entry, tab);
  }

  const countIn = (entries: PublicListEntry[], tab: ListTabKey) => entries.filter((entry) => matchesTab(entry, tab)).length;
  const tabs = $derived.by((): ListTab[] => {
    const statusTabs = listStatuses
      .filter((status) => countIn(allEntries, status))
      .map((status): ListTab => ({ key: status, label: formatListStatus(status, type), count: countIn(periodEntries, status), color: statusColor(status) }));
    const listTabs = customLists.map((name): ListTab => ({ key: `list:${name}`, label: name, count: countIn(periodEntries, `list:${name}`) }));
    const all: ListTab = { key: 'ALL', label: 'Tout', count: periodEntries.length };
    return isStatusReplaced ? [all, ...listTabs, ...statusTabs] : [all, ...statusTabs, ...listTabs];
  });
  const firstListTab = $derived(tabs.find((tab) => tab.key.startsWith('list:') && tab.count));
  const activeTab: ListTabKey = $derived(pickedTab ?? (isStatusReplaced && firstListTab ? firstListTab.key : 'CURRENT'));
  const countStatus = (status: string) => allEntries.filter((entry) => entry.status === status).length;

  const sorters: Record<SortKey, (a: PublicListEntry, b: PublicListEntry) => number> = {
    updated: (a, b) => b.updatedAt - a.updatedAt,
    title: (a, b) => a.media.title.userPreferred.localeCompare(b.media.title.userPreferred),
    score: (a, b) => b.score - a.score,
    progress: (a, b) => b.progress - a.progress,
  };

  const visibleEntries = $derived.by(() => {
    const query = normalizeForMatch(filter);
    return periodEntries
      .filter((entry) => matchesTab(entry, activeTab))
      .filter((entry) => !query || searchableTitles(entry).some((title) => normalizeForMatch(title).includes(query)))
      .sort(sorters[sortKey]);
  });

  // <-- Les anime en diffusion passent devant, dans leur propre groupe : ce sont ceux qui bougent chaque semaine -->
  const entryGroups = $derived.by(() => {
    if (type !== 'ANIME') return [{ title: '', entries: visibleEntries }];
    const airing = visibleEntries.filter((entry) => entry.media.status === 'RELEASING');
    const rest = visibleEntries.filter((entry) => entry.media.status !== 'RELEASING');
    if (!airing.length || !rest.length) return [{ title: '', entries: visibleEntries }];
    return [
      { title: 'En diffusion', entries: airing },
      { title: 'Le reste du dossier', entries: rest },
    ];
  });
</script>

{#snippet profileLink()}
  <a class="btn" href="#{userPath(params.name ?? '')}"><Icon name="user" size={14} /> Voir le profil</a>
{/snippet}

<div class="page">
  <PageHeader
    title={isOwnList ? `Mes ${typeLabel}` : `Les ${typeLabel} de ${params.name}`}
    note={isLoaded ? `${allEntries.length} dossiers · ${countStatus('CURRENT')} en cours · ${countStatus('COMPLETED')} résolus` : undefined}
    actions={isOwnList ? undefined : profileLink}
  />

  <div class="toolbar">
    <ListTabs {tabs} active={activeTab} onpick={(key) => (pickedTab = key)} />

    <div class="controls">
      <input class="input" type="search" placeholder="Chercher un titre" bind:value={filter} />
      <select class="select" bind:value={sortKey} aria-label="Trier">
        <option value="updated">Derniers modifiés</option>
        <option value="title">Titre</option>
        <option value="score">Note</option>
        <option value="progress">Progression</option>
      </select>
      <button class="btn btn-ghost" type="button" aria-label="Changer l'affichage" title="Changer l'affichage" onclick={() => (viewMode = viewMode === 'rows' ? 'grid' : 'rows')}>
        <Icon name={viewMode === 'rows' ? 'grid' : 'rows'} />
      </button>
    </div>
  </div>

  {#if type === 'ANIME'}
    <SeasonRangeFilter bind:range={seasonRange} />
  {/if}

  {#if !isLoaded}
    <LoadingState />
  {:else if !visibleEntries.length}
    <EmptyState title="Aucun dossier ici" message={filter || isSeasonRangeSet(seasonRange) ? 'Rien ne correspond à ta recherche.' : 'Cette partie de la liste est vide.'} />
  {:else}
    {#each entryGroups as group (group.title)}
      {#if group.title}<h2 class="note-label group-title">{group.title} <span class="count">{group.entries.length}</span></h2>{/if}
      {#if viewMode === 'rows'}
        <div class="rows">
          {#each group.entries as entry (entry.id)}
            <ListRow {entry} onedit={isOwnList ? () => (editing = entry.media) : undefined} />
          {/each}
        </div>
      {:else}
        <div class="media-grid">
          {#each group.entries as entry (entry.id)}
            <MediaCard media={entry.media} userScore={entry.score ? formatUserScore(entry.score, session.scoreFormat) : null}>
              {#snippet overlay()}{formatProgress(entry.progress, totalUnits(entry.media), entry.media)}{/snippet}
            </MediaCard>
          {/each}
        </div>
      {/if}
    {/each}
  {/if}
</div>

{#if editing}
  <ListEditor media={editing} open onclose={() => (editing = null)} />
{/if}

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space3);
    margin-bottom: var(--space4);
  }

  .count {
    color: var(--textFaint);
    font-size: var(--fontSizeXs);
  }

  .controls {
    display: flex;
    gap: var(--space2);
  }

  .controls .input {
    width: 220px;
  }

  .controls .select {
    width: 150px;
  }

  .group-title {
    display: flex;
    margin-top: var(--space5);
  }

  .group-title:first-of-type {
    margin-top: 0;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
  }
</style>
