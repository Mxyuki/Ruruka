<script lang="ts">
  import { untrack } from 'svelte';
  import { findUserByName, type SocialUser } from '../../api/queries/social';
  import Icon from '../../components/Icon.svelte';
  import Modal from '../../components/Modal.svelte';
  import { forbiddenNameCharacters, partnerKey, type Partner } from '../../lib/groupWatchNote';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import PartnerDot from './PartnerDot.svelte';
  import RewriteProgress from './RewriteProgress.svelte';
  import { formatRewriteTime } from './rewriteTime';

  interface Props {
    partner: Partner;
    onclose: () => void;
    /** The partner as now written in the notes. */
    onrenamed: (renamed: Partner) => void;
  }

  let { partner, onclose, onrenamed }: Props = $props();

  const maxNameLength = 30;

  let isOnAniList = $state(true);
  let name = $state(untrack(() => partner.name));
  let foundUser = $state<SocialUser | null>(null);
  let checkedName = $state<string | null>(null);
  let isChecking = $state(false);

  const typedName = $derived(name.trim());
  const isRunning = $derived(sharedWatches.rewriteProgress !== null);
  const noteCount = $derived(sharedWatches.renameRewrites(partner, partner).length);
  const isChecked = $derived(checkedName !== null && checkedName.toLowerCase() === typedName.toLowerCase());
  const renamed = $derived.by((): Partner | null => {
    if (!isOnAniList) return typedName ? { name: typedName, isOnAniList: false } : null;
    return isChecked && foundUser ? { name: foundUser.name, isOnAniList: true } : null;
  });
  const problem = $derived.by(() => {
    if (!typedName) return isOnAniList ? 'Écris son pseudo AniList.' : 'Écris son nom.';
    if (forbiddenNameCharacters.test(typedName)) return 'Un nom ne peut pas contenir de point, de virgule ni de @.';
    if (typedName.length > maxNameLength) return `${maxNameLength} caractères au plus.`;
    if (isOnAniList && isChecked && !foundUser) return `Aucun membre AniList ne s’appelle ${checkedName}.`;
    if (renamed && partnerKey(renamed) === partnerKey(partner) && renamed.name === partner.name) return 'C’est déjà ce nom-là.';
    return null;
  });

  async function checkName() {
    if (!typedName || isChecking) return;
    isChecking = true;
    try {
      foundUser = await findUserByName(typedName);
      checkedName = typedName;
    } catch (error) {
      toasts.error(error, 'Impossible de vérifier ce pseudo sur AniList');
    } finally {
      isChecking = false;
    }
  }

  async function apply() {
    if (!renamed || problem) return;
    const target = renamed;
    try {
      const failedCount = await sharedWatches.rewriteNotes(sharedWatches.renameRewrites(partner, target));
      if (!failedCount) toasts.success(`Toutes les notes disent maintenant ${target.isOnAniList ? '@' : ''}${target.name} !`);
      onrenamed(target);
      onclose();
    } catch (error) {
      toasts.error(error, 'Impossible de mettre les notes à jour');
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !isOnAniList) return;
    event.preventDefault();
    void checkName();
  }
</script>

<Modal open title="Mettre à jour {partner.name}" width="520px" onclose={() => !isRunning && onclose()}>
  {#if isRunning}
    <RewriteProgress />
  {:else}
    <!-- Nouveau nom ou compte AniList -->
    <p class="lead">
      {partner.isOnAniList ? 'Son pseudo AniList a changé ? Écris le nouveau.' : 'Ce complice a maintenant un compte AniList ? Relie-le.'}
    </p>
    <div class="kind">
      <label><input type="radio" bind:group={isOnAniList} value={true} /> Compte AniList</label>
      <label><input type="radio" bind:group={isOnAniList} value={false} /> Simple nom, hors AniList</label>
    </div>
    <div class="name-line">
      <input class="input" type="text" placeholder={isOnAniList ? 'Pseudo AniList' : 'Prénom ou surnom'} bind:value={name} onkeydown={onKeydown} />
      {#if isOnAniList}
        <button class="btn btn-secondary btn-sm" type="button" disabled={!typedName || isChecking || isChecked} onclick={checkName}>
          {isChecking ? 'On cherche…' : 'Vérifier'}
        </button>
      {/if}
    </div>

    {#if isOnAniList && isChecked && foundUser}
      <p class="found"><PartnerDot name={foundUser.name} avatarUrl={foundUser.avatar.medium} size={28} /> @{foundUser.name} <Icon name="check" size={14} /></p>
    {:else if isOnAniList && !isChecked && typedName}
      <p class="faint note">Vérifie le pseudo : on ne l’écrit dans tes notes qu’une fois trouvé sur AniList.</p>
    {/if}
    {#if problem && typedName}<p class="faint note">{problem}</p>{/if}

    <!-- Ce que coûte la mise à jour -->
    <p class="cost">
      {noteCount} note{noteCount > 1 ? 's' : ''} à réécrire · <strong>{formatRewriteTime(noteCount)}</strong>
    </p>
  {/if}

  {#snippet footer()}
    <button class="btn btn-ghost" type="button" disabled={isRunning} onclick={onclose}>Annuler</button>
    <button class="btn btn-primary" type="button" disabled={!renamed || Boolean(problem) || isRunning || !noteCount} onclick={apply}>
      {isRunning ? 'On réécrit…' : 'Mettre à jour les notes'}
    </button>
  {/snippet}
</Modal>

<style>
  .lead {
    margin-bottom: var(--space3);
  }

  .kind {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space4);
    margin-bottom: var(--space2);
    font-size: var(--fontSizeSm);
    font-weight: 700;
  }

  .kind label {
    display: inline-flex;
    align-items: center;
    gap: var(--space1);
  }

  .name-line {
    display: flex;
    gap: var(--space2);
  }

  .name-line .input {
    flex: 1;
  }

  .found {
    display: flex;
    align-items: center;
    gap: var(--space2);
    margin-top: var(--space2);
    font-weight: 800;
  }

  .note {
    margin-top: var(--space2);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .cost {
    margin-top: var(--space4);
    color: var(--textSoft);
  }
</style>
