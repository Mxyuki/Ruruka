<script lang="ts">
  import type { Tab } from '../../lib/router.svelte';
  import TabEntryView from './TabEntryView.svelte';

  interface Props {
    tab: Tab;
    isShown: boolean;
  }

  let { tab, isShown }: Props = $props();

  let pane = $state<HTMLElement>();

  // <-- Le router lit le défilement de cet onglet pour s'en souvenir quand on change de page -->
  $effect(() => {
    if (!pane) return;
    tab.scrollElement = pane;
    return () => {
      tab.rememberScroll();
      tab.scrollElement = null;
    };
  });

  // <-- Une nouvelle page de l'onglet commence en haut ; celles qui le veulent reprennent leur défilement elles-mêmes -->
  $effect(() => {
    void tab.current.key;
    pane?.scrollTo({ top: 0 });
  });
</script>

<!-- Un onglet caché garde sa page et son défilement, sans être cliquable -->
<div class="tab-pane" class:is-hidden={!isShown} bind:this={pane} inert={!isShown}>
  {#key tab.current.key}
    <TabEntryView {tab} entry={tab.current} />
  {/key}
</div>

<style>
  .tab-pane {
    position: absolute;
    inset: 0;
    overflow-y: auto;
  }

  .tab-pane.is-hidden {
    visibility: hidden;
  }
</style>
