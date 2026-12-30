<script lang="ts">
  import { fetchFranchise, fetchMedia, type FranchiseEntry } from '../../api/queries/media';
  import EmptyState from '../../components/EmptyState.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import { currentTabPage, type RouteParams } from '../../lib/router.svelte';
  import { session } from '../../state/session.svelte';
  import { searchTabLabel } from '../../state/siteSearch.svelte';
  import ReleaseResults from './ReleaseResults.svelte';

  let { params }: { params: RouteParams } = $props();

  const tabPage = currentTabPage();
  const episode = $derived(Number(tabPage.query().get('episode')) || undefined);
  const details = $derived(fetchMedia(Number(params.id)));
  // <-- La franchise sert à écarter les autres saisons : sans elle, la recherche marche, avec plus d'intrus -->
  const franchise = $derived(fetchFranchise(Number(params.id)).catch((): FranchiseEntry[] => []));
  $effect(() => tabPage.describeWhenLoaded(details, (media) => searchTabLabel(media, episode)));
</script>

<div class="page">
  {#if !session.searchSite}
    <EmptyState title="Aucun site de recherche" message="Indique le site où chercher tes épisodes : Ruruka lira ses résultats ici.">
      <a class="btn btn-primary btn-sm" href="#/settings">Ouvrir les réglages</a>
    </EmptyState>
  {:else}
    {#await Promise.all([details, franchise])}
      <LoadingState />
    {:then [media, entries]}
      {#key session.searchSite}
        <ReleaseResults {media} franchise={entries} {episode} />
      {/key}
    {:catch error}
      <EmptyState title="Dossier inaccessible" message={error.message} />
    {/await}
  {/if}
</div>
