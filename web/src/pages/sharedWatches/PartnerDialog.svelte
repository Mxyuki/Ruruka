<script lang="ts">
  import { untrack } from 'svelte';
  import type { ListEntry } from '../../api/types';
  import Modal from '../../components/Modal.svelte';
  import Icon from '../../components/Icon.svelte';
  import { partnerKey, type Partner } from '../../lib/groupWatchNote';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import PartnerFinder from './PartnerFinder.svelte';
  import { peopleOf } from './watchList';

  interface Props {
    entry: ListEntry;
    onclose: () => void;
  }

  let { entry, onclose }: Props = $props();

  // <-- On part des participants déjà notés : la fenêtre ne modifie la note qu'à l'enregistrement -->
  let partners = $state<Partner[]>(sharedWatches.partnersOf(untrack(() => entry)));
  let isSaving = $state(false);
  const known = $derived(
    peopleOf(
      sharedWatches.entries.map((other) => ({ entry: other, partners: sharedWatches.partnersOf(other) })),
      (partner) => sharedWatches.avatarOf(partner),
    ),
  );
  /** Avatars seen in the finder, for people whose AniList list isn't loaded yet. */
  let foundAvatars = $state<Record<string, string>>({});

  function add(partner: Partner, avatarUrl: string | null, userId?: number) {
    if (avatarUrl) foundAvatars[partnerKey(partner)] = avatarUrl;
    if (userId) sharedWatches.rememberPartnerId(partner.name, userId);
    if (partners.some((other) => partnerKey(other) === partnerKey(partner))) return;
    partners = [...partners, partner];
  }

  function remove(partner: Partner) {
    partners = partners.filter((other) => partnerKey(other) !== partnerKey(partner));
  }

  async function save() {
    isSaving = true;
    try {
      await sharedWatches.savePartners(entry, partners);
      toasts.success(partners.length ? 'Les participants sont notés !' : 'Plus personne n’est noté sur cet anime.');
      onclose();
    } catch (error) {
      toasts.error(error, 'Impossible d’enregistrer les participants');
    } finally {
      isSaving = false;
    }
  }
</script>

<Modal open title="Avec qui as-tu vu {entry.media.title.userPreferred} ?" width="560px" {onclose}>
  <!-- Participants choisis -->
  <div class="chosen">
    {#each partners as partner (partnerKey(partner))}
      <span class="chosen-chip">
        <PartnerDot name={partner.name} avatarUrl={foundAvatars[partnerKey(partner)] ?? sharedWatches.avatarOf(partner)} size={22} />
        {partner.isOnAniList ? `@${partner.name}` : partner.name}
        <button type="button" aria-label="Retirer {partner.name}" onclick={() => remove(partner)}><Icon name="close" size={10} /></button>
      </span>
    {:else}
      <p class="faint empty">Personne pour l’instant : choisis dans tes suivis ou cherche un pseudo.</p>
    {/each}
  </div>

  <PartnerFinder chosen={partners} {known} onadd={add} />

  <p class="faint hint">Les noms s’écrivent au début de ta note AniList (« Vu avec : @Léa, Maman. »), ta note perso reste derrière.</p>

  {#snippet footer()}
    <button class="btn btn-ghost" type="button" onclick={onclose}>Annuler</button>
    <button class="btn btn-primary" type="button" disabled={isSaving} onclick={save}>{isSaving ? 'On note…' : 'Enregistrer'}</button>
  {/snippet}
</Modal>

<style>
  .chosen {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
    min-height: 34px;
    margin-bottom: var(--space4);
  }

  .chosen-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 6px 3px 4px;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorBlond);
    font-size: var(--fontSizeSm);
    font-weight: 800;
  }

  .chosen-chip button {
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

  .chosen-chip button:hover {
    background: var(--colorStrawberry);
  }

  .empty,
  .hint {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .hint {
    margin-top: var(--space3);
  }
</style>
