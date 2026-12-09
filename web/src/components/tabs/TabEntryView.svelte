<script lang="ts">
  import { fly } from 'svelte/transition';
  import { matchRoute, provideTabPage, type Tab, type TabEntry } from '../../lib/router.svelte';
  import { routes } from '../../lib/routes';
  import EmptyState from '../EmptyState.svelte';
  import LoadingState from '../LoadingState.svelte';

  interface Props {
    tab: Tab;
    entry: TabEntry;
  }

  let { tab, entry }: Props = $props();

  const reducesMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pageEnter = { y: 12, duration: reducesMotion ? 0 : 280 };

  // <-- Une entrée garde sa page : seule sa requête peut changer ensuite, sans recharger la page -->
  const setup = (() => {
    provideTabPage(tab, entry);
    return matchRoute(routes, entry.path);
  })();
</script>

{#if setup}
  {#await setup.route.load()}
    <LoadingState />
  {:then page}
    <div in:fly={pageEnter}>
      <page.default params={setup.params} />
    </div>
  {:catch error}
    <EmptyState title="Cette page n’a pas pu se charger" message={String(error)} />
  {/await}
{:else}
  <EmptyState title="Affaire classée… rien ici" message="Cette page n’existe pas." />
{/if}
