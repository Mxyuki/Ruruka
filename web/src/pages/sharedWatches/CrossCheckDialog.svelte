<script lang="ts">
  import { untrack } from 'svelte';
  import { fetchNotedList, type NotedList } from '../../api/queries/list';
  import { fetchMediaSummaries } from '../../api/queries/media';
  import type { MediaSummary } from '../../api/types';
  import BulkProgressBar from '../../components/BulkProgressBar.svelte';
  import { bulkPaceNote, formatBulkTime } from '../../components/bulkTime';
  import Modal from '../../components/Modal.svelte';
  import { partnerKey } from '../../lib/groupWatchNote';
  import { mediaList } from '../../state/mediaList.svelte';
  import { session } from '../../state/session.svelte';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import { crossCheckRewrites, entriesNamingViewer, findSharedWatches, friendAsPartner, otherCandidates, type CrossCheckFind } from './crossCheck';
  import CrossCheckMembers from './CrossCheckMembers.svelte';
  import CrossCheckPicks from './CrossCheckPicks.svelte';
  import FriendNameField from '../../components/FriendNameField.svelte';

  interface Props {
    /** The friend's AniList name when known. */
    friendName?: string;
    onclose: () => void;
  }

  let { friendName = '', onclose }: Props = $props();

  type Step = 'ask' | 'pick' | 'members' | 'confirm';

  let step = $state<Step>('ask');
  let name = $state(untrack(() => friendName));
  /** What is being read while the friend's notes load, with the request count. */
  let loadingLabel = $state<string | null>(null);
  let notedList = $state<NotedList | null>(null);
  let finds = $state<CrossCheckFind[]>([]);
  let pickedIds = $state<number[]>([]);
  let keptKeys = $state<string[]>([]);

  const viewerName = $derived(session.viewer?.name ?? '');
  const isRunning = $derived(sharedWatches.rewriteProgress !== null);
  const friend = $derived(notedList ? friendAsPartner(notedList) : null);
  const pickedFinds = $derived(finds.filter((find) => pickedIds.includes(find.media.id)));
  const candidates = $derived(otherCandidates(pickedFinds));
  // <-- Un anime où l'ami est déjà noté ne change que si l'on garde un des autres complices -->
  const changingFinds = $derived(
    pickedFinds.filter((find) => find.situation !== 'othersMissing' || find.missingOthers.some((partner) => keptKeys.includes(partnerKey(partner)))),
  );
  const askProblem = $derived(name.trim().toLowerCase() === viewerName.toLowerCase() ? 'C’est ton propre pseudo : écris celui de ton ami.' : null);

  // <-- Une requête légère pour ses notes, puis les titres des seuls anime absents de ta liste (50 par requête) -->
  async function openFriendList() {
    const userName = name.trim();
    if (!userName || askProblem || loadingLabel) return;
    try {
      loadingLabel = 'On lit ses notes (requête 1)…';
      const list = await fetchNotedList(userName);
      const namingEntries = entriesNamingViewer(list, viewerName);
      const missingIds = namingEntries.map((entry) => entry.mediaId).filter((id) => !mediaList.entryFor(id));
      const fetched = new Map<number, MediaSummary>();
      if (missingIds.length) {
        loadingLabel = `On retrouve ${missingIds.length} titre${missingIds.length > 1 ? 's' : ''} absent${missingIds.length > 1 ? 's' : ''} de ta liste (requête 2)…`;
        for (const media of await fetchMediaSummaries(missingIds)) fetched.set(media.id, media);
      }
      notedList = list;
      sharedWatches.rememberPartnerId(list.user.name, list.user.id);
      finds = findSharedWatches(list, namingEntries, {
        viewerName,
        entryFor: (id) => mediaList.entryFor(id),
        isGroupWatch: (id) => sharedWatches.isGroupWatch(id),
        mediaFor: (id) => mediaList.entryFor(id)?.media ?? fetched.get(id),
      });
      pickedIds = finds.filter((find) => find.situation !== 'notInList').map((find) => find.media.id);
      step = 'pick';
    } catch (error) {
      toasts.error(error, 'Impossible d’ouvrir le carnet de cet ami');
    } finally {
      loadingLabel = null;
    }
  }

  function afterPick() {
    keptKeys = candidates.map((candidate) => partnerKey(candidate.partner));
    step = candidates.length ? 'members' : 'confirm';
  }

  async function apply() {
    if (!friend) return;
    try {
      const failedCount = await sharedWatches.rewriteNotes(crossCheckRewrites(changingFinds, friend, new Set(keptKeys)));
      if (!failedCount) toasts.success(`Ton carnet est à jour avec celui de ${friend.name} !`);
      onclose();
    } catch (error) {
      toasts.error(error, 'Impossible de mettre les notes à jour');
    }
  }

</script>

<Modal open title="Croiser avec le carnet d’un ami" width="600px" onclose={() => !isRunning && onclose()}>
  {#if sharedWatches.rewriteProgress}
    <BulkProgressBar progress={sharedWatches.rewriteProgress} unit="note" doneLabel="réécrites" />
  {:else if step === 'ask'}
    <!-- Pseudo de l'ami -->
    <p class="lead">
      Ton ami note aussi ses group watch dans Ruruka ? On lit ses notes AniList et on retrouve les anime où il t’a noté·e, pour les ajouter aux tiennes.
    </p>
    <FriendNameField bind:value={name} onenter={openFriendList} />
    {#if askProblem}<p class="faint note">{askProblem}</p>{/if}
    {#if loadingLabel}
      <p class="loading"><progress></progress> {loadingLabel}</p>
    {:else}
      <p class="faint note">Une requête AniList pour toute sa liste, une de plus si des anime manquent à la tienne.</p>
    {/if}
  {:else if step === 'pick' && friend}
    {#if finds.length}
      <p class="lead">{friend.name} t’a noté·e sur {finds.length} anime qui manquent à ton carnet. Décoche ceux à laisser tels quels.</p>
      <CrossCheckPicks {finds} friendName={friend.name} bind:pickedIds />
    {:else}
      <p class="lead">Rien à ajouter : soit {friend.name} ne t’a noté·e sur aucun anime, soit ton carnet dit déjà tout.</p>
    {/if}
  {:else if step === 'members' && friend}
    <CrossCheckMembers {candidates} friendName={friend.name} bind:keptKeys />
  {:else if step === 'confirm' && friend}
    <!-- Récapitulatif avant la réécriture -->
    <p class="lead">
      {changingFinds.length} note{changingFinds.length > 1 ? 's' : ''} à réécrire, avec @{friend.name}{keptKeys.length ? ` et ${keptKeys.length} autre${keptKeys.length > 1 ? 's' : ''} complice${keptKeys.length > 1 ? 's' : ''}` : ''}.
    </p>
    <p class="cost">
      Temps estimé : <strong>{formatBulkTime(changingFinds.length)}</strong>
    </p>
    <p class="faint note">{bulkPaceNote('note')}</p>
    <p class="faint note">Les anime absents de ta liste y sont ajoutés avec le statut de {friend.name}, et tous rejoignent « {sharedWatches.listName} ».</p>
  {/if}

  {#snippet footer()}
    <button class="btn btn-ghost" type="button" disabled={isRunning} onclick={onclose}>{step === 'pick' && !finds.length ? 'Fermer' : 'Annuler'}</button>
    {#if step === 'ask'}
      <button class="btn btn-primary" type="button" disabled={!name.trim() || Boolean(askProblem) || loadingLabel !== null} onclick={openFriendList}>
        {loadingLabel ? 'On lit son carnet…' : 'Ouvrir son carnet'}
      </button>
    {:else if step === 'pick' && finds.length}
      <button class="btn btn-primary" type="button" disabled={!pickedIds.length} onclick={afterPick}>Continuer</button>
    {:else if step === 'members'}
      <button class="btn btn-primary" type="button" onclick={() => (step = 'confirm')}>Continuer</button>
    {:else if step === 'confirm'}
      <button class="btn btn-primary" type="button" disabled={isRunning || !changingFinds.length} onclick={apply}>Mettre à jour les notes</button>
    {/if}
  {/snippet}
</Modal>

<style>
  .lead {
    margin-bottom: var(--space3);
  }

  .note {
    margin-top: var(--space2);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .cost {
    color: var(--textSoft);
  }

  .loading {
    display: flex;
    align-items: center;
    gap: var(--space2);
    margin-top: var(--space2);
    font-weight: 700;
  }

  .loading progress {
    width: 90px;
    accent-color: var(--colorStar);
  }
</style>
