<script lang="ts">
  import EmptyState from '../../components/EmptyState.svelte';
  import Icon from '../../components/Icon.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import MediaCard from '../../components/MediaCard.svelte';
  import PageHeader from '../../components/PageHeader.svelte';
  import { forYou } from '../../state/forYou.svelte';
  import { mediaList } from '../../state/mediaList.svelte';

  type Shelf = 'all' | 'new' | 'planned';

  const shelves: [Shelf, string][] = [
    ['all', 'Tout'],
    ['new', 'Pas dans ma liste'],
    ['planned', 'Dans « À voir »'],
  ];

  let shelf = $state<Shelf>('all');
  let investigation = $state(forYou.load());
  let isReloading = $state(false);

  const shown = $derived(
    (forYou.picks ?? []).filter((pick) => shelf === 'all' || Boolean(mediaList.entryFor(pick.media.id)) === (shelf === 'planned')),
  );

  async function reload() {
    isReloading = true;
    investigation = forYou.load(true);
    // <-- L'échec s'affiche à la place de la grille : ici il ne faut que rendre le bouton -->
    await investigation.catch(() => undefined);
    isReloading = false;
  }
</script>

<div class="page">
  <PageHeader title="Pour toi" note="Des pistes tirées de tes genres et mots-clés préférés, renouvelées chaque semaine">
    {#snippet actions()}
      <div class="actions">
        {#each shelves as [value, label] (value)}
          <button class="chip" class:is-active={shelf === value} type="button" aria-pressed={shelf === value} onclick={() => (shelf = value)}>{label}</button>
        {/each}
        <button class="btn btn-sm" type="button" title="Relire ta liste et refaire la sélection" disabled={isReloading} onclick={reload}>
          <Icon name="refresh" size={14} /> Refaire l’enquête
        </button>
      </div>
    {/snippet}
  </PageHeader>

  {#await investigation}
    <LoadingState label="Mashutan étudie tes goûts…" />
  {:then}
    {#if shown.length}
      <p class="count faint">{shown.length} piste{shown.length > 1 ? 's' : ''} que tu n’as pas encore vue{shown.length > 1 ? 's' : ''}, la plus prometteuse d’abord</p>
      <div class="media-grid">
        {#each shown as pick (pick.media.id)}
          <MediaCard media={pick.media} subtitle={pick.reasons.join(' · ')} hasStatusLabel />
        {/each}
      </div>
    {:else}
      <EmptyState title="Aucune piste ici" message="Essaie un autre filtre, ou refais l’enquête." />
    {/if}
  {:catch error}
    <EmptyState title="L’enquête n’a pas abouti" message={error.message} />
  {/await}
</div>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
  }

  .count {
    margin: calc(var(--space4) * -1) 0 var(--space5);
    font-size: var(--fontSizeSm);
  }
</style>
