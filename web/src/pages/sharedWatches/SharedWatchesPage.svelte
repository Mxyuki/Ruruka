<script lang="ts">
  import { untrack } from 'svelte';
  import { fetchEpisodeDurations } from '../../api/queries/media';
  import type { ListEntry } from '../../api/types';
  import EmptyState from '../../components/EmptyState.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import PageHeader from '../../components/PageHeader.svelte';
  import Icon from '../../components/Icon.svelte';
  import { partnerKey, type Partner } from '../../lib/groupWatchNote';
  import { mediaList } from '../../state/mediaList.svelte';
  import { session } from '../../state/session.svelte';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import CrossCheckDialog from './CrossCheckDialog.svelte';
  import ListChooser from './ListChooser.svelte';
  import PartnerDialog from './PartnerDialog.svelte';
  import PersonSheet from './PersonSheet.svelte';
  import RenamePartnerDialog from './RenamePartnerDialog.svelte';
  import { statsWith, watchersOf } from './recap';
  import SessionSuggestions from './SessionSuggestions.svelte';
  import SharedWatchRow from './SharedWatchRow.svelte';
  import WatchFilters from './WatchFilters.svelte';
  import { countByStatus, filterRows, peopleOf, sortRows, type StatusFilter, type WatchRow, type WatchSort } from './watchList';

  let status = $state<StatusFilter>('all');
  let sort = $state<WatchSort>('status');
  let search = $state('');
  let selectedKeys = $state<string[]>([]);
  let editing = $state<ListEntry | null>(null);
  let renaming = $state<Partner | null>(null);
  /** The friend whose notes are crossed with the viewer's; an empty name asks for it. */
  let crossCheckName = $state<string | null>(null);
  let durations = $state<Map<number, number | null>>(new Map());

  const viewer = $derived({ name: session.viewer?.name ?? 'Toi', avatarUrl: session.viewer?.avatar.medium ?? '' });
  const rows = $derived<WatchRow[]>(sharedWatches.entries.map((entry) => ({ entry, partners: sharedWatches.partnersOf(entry) })));
  const people = $derived(peopleOf(rows, (partner) => sharedWatches.avatarOf(partner)));
  // <-- Une personne qui n'est plus notée nulle part ne filtre plus rien -->
  const personKeys = $derived(selectedKeys.filter((key) => people.some((person) => person.key === key)));
  const shownRows = $derived(sortRows(filterRows(rows, { status, personKeys, search }), sort, sharedWatches.lastWatched));
  const partnersKey = $derived(rows.map((row) => `${row.entry.mediaId}:${row.partners.map(partnerKey).join('+')}`).join(','));
  const idsKey = $derived(rows.map((row) => row.entry.mediaId).join(','));
  const isRewriting = $derived(sharedWatches.rewriteProgress !== null);

  // <-- Fiche d'une personne : dès qu'elle est seule dans le filtre « Avec » -->
  const sheet = $derived.by(() => {
    const person = personKeys.length === 1 ? people.find((choice) => choice.key === personKeys[0]) : undefined;
    if (!person) return null;
    const entries = rows.filter((row) => row.partners.some((partner) => partnerKey(partner) === person.key)).map((row) => row.entry);
    const state = person.partner.isOnAniList ? sharedWatches.partnerList(person.partner.name) : undefined;
    const partnerEntries = state?.status === 'ready' ? state.list.entries : [];
    return { person, stats: statsWith(entries, partnerEntries, durations) };
  });

  // <-- Pendant une réécriture en série, rien n'est rechargé : une seule fois à la fin, pour ménager la limite AniList -->
  $effect(() => {
    if (!partnersKey || isRewriting) return;
    untrack(() => void sharedWatches.loadPartnerLists());
  });

  // <-- Les derniers épisodes ne dépendent que des anime, pas des noms notés -->
  $effect(() => {
    if (!idsKey || isRewriting) return;
    untrack(() => void sharedWatches.loadLastWatched());
  });

  // <-- Les durées ne servent qu'à la fiche d'une personne : demandées seulement quand une fiche s'ouvre -->
  const isSheetShown = $derived(personKeys.length === 1);
  $effect(() => {
    if (!idsKey || isRewriting || !isSheetShown) return;
    untrack(() => {
      fetchEpisodeDurations(rows.map((row) => row.entry.mediaId))
        .then((loaded) => (durations = loaded))
        .catch((error: unknown) => toasts.error(error, 'Impossible de connaître la durée des épisodes'));
    });
  });
</script>

<div class="page">
  <PageHeader title="Group watch" note="Les enquêtes menées à plusieurs : avec qui, en combien de temps, et qui a mis quelle note">
    {#snippet actions()}
      {#if sharedWatches.hasList}
        <button class="btn btn-secondary btn-sm" type="button" disabled={!mediaList.isLoaded('ANIME')} onclick={() => (crossCheckName = '')}>
          <Icon name="users" size={14} /> Croiser avec un ami
        </button>
        <ListChooser isCompact />
      {/if}
    {/snippet}
  </PageHeader>

  {#if sharedWatches.suggestions.length}
    <SessionSuggestions />
  {/if}

  {#if !sharedWatches.hasList}
    {#if sharedWatches.listName}
      <p class="lost faint">La liste « {sharedWatches.listName} » n’existe plus sur AniList : choisis-en une autre.</p>
    {/if}
    <ListChooser />
  {:else if !mediaList.isLoaded('ANIME')}
    <LoadingState label="On ouvre ton carnet…" />
  {:else if !rows.length}
    <EmptyState
      title="Aucun group watch pour l’instant"
      message="Ajoute des anime à ta liste « {sharedWatches.listName} » (depuis la fiche d’un anime) : ils apparaîtront ici."
    />
  {:else}
    <WatchFilters {people} statusCounts={countByStatus(rows)} bind:selectedKeys bind:status bind:sort bind:search />

    {#if sheet}
      <PersonSheet
        partner={sheet.person.partner}
        avatarUrl={sheet.person.avatarUrl}
        stats={sheet.stats}
        onrename={() => (renaming = sheet.person.partner)}
        oncrosscheck={() => (crossCheckName = sheet.person.partner.name)}
      />
    {/if}

    <div class="rows">
      {#each shownRows as row (row.entry.mediaId)}
        <SharedWatchRow
          entry={row.entry}
          watchers={watchersOf(row.entry, row.partners, viewer, (name) => sharedWatches.partnerList(name))}
          lastWatchedAt={sharedWatches.lastWatched.get(row.entry.mediaId) ?? null}
          onedit={() => (editing = row.entry)}
        />
      {:else}
        <p class="faint none">Aucun group watch ne correspond à ces filtres.</p>
      {/each}
    </div>
  {/if}
</div>

{#if editing}
  <PartnerDialog entry={editing} onclose={() => (editing = null)} />
{/if}

{#if renaming}
  <RenamePartnerDialog partner={renaming} onclose={() => (renaming = null)} onrenamed={(renamed) => (selectedKeys = [partnerKey(renamed)])} />
{/if}

{#if crossCheckName !== null}
  <CrossCheckDialog friendName={crossCheckName} onclose={() => (crossCheckName = null)} />
{/if}

<style>
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space3);
  }

  .lost,
  .none {
    margin-bottom: var(--space3);
    font-family: var(--fontHand);
    font-size: var(--fontSizeLg);
  }
</style>
