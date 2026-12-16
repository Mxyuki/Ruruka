<script lang="ts">
  import { router, type Tab } from '../../lib/router.svelte';
  import { defaultTitleFor } from '../../lib/routes';
  import Icon from '../Icon.svelte';
  import TabList from './TabList.svelte';

  interface Props {
    loadedTabIds: Set<number>;
  }

  let { loadedTabIds }: Props = $props();

  let strip = $state<HTMLElement>();
  let isListOpen = $state(false);

  const labelOf = (tab: Tab) => tab.current.title ?? defaultTitleFor(tab.current.path);

  // <-- Chaque intercalaire garde sa couleur de papier et son inclinaison, quel que soit son rang -->
  const tints = ['var(--colorStrawberry)', 'var(--colorSky)', 'var(--colorStar)', 'var(--colorLilac)', 'var(--colorMauve)'];
  const tintOf = (tab: Tab) => tints[tab.id % tints.length];
  const tiltOf = (tab: Tab) => `${((tab.id * 37) % 5) * 0.4 - 0.8}deg`;

  // <-- L'onglet affiché reste visible dans la bande, même au milieu de nombreux onglets -->
  $effect(() => {
    const activeId = router.activeTab.id;
    strip?.querySelector(`[data-tab-id="${activeId}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  // <-- La molette fait défiler la bande de côté -->
  function scrollSideways(event: WheelEvent) {
    if (!strip || event.deltaX !== 0) return;
    event.preventDefault();
    strip.scrollLeft += event.deltaY;
  }

  // <-- Clic molette sur un onglet : il se ferme, comme dans un navigateur -->
  function closeOnMiddleClick(event: MouseEvent, tab: Tab) {
    if (event.button !== 1) return;
    event.preventDefault();
    router.close(tab.id);
  }

  // <-- Glisser un onglet sur un autre lui prend sa place, comme dans un navigateur -->
  let draggedTabId = $state<number | null>(null);
  let overTabId = $state<number | null>(null);

  function startDrag(event: DragEvent, tab: Tab) {
    draggedTabId = tab.id;
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', labelOf(tab));
  }

  function hover(event: DragEvent, tab: Tab) {
    if (draggedTabId === null) return;
    event.preventDefault();
    overTabId = tab.id;
  }

  // <-- Un onglet venu de la droite se pose avant la cible, un onglet venu de la gauche après -->
  function dropSideOf(tab: Tab): 'before' | 'after' | null {
    if (overTabId !== tab.id || draggedTabId === null || draggedTabId === tab.id) return null;
    const draggedIndex = router.tabs.findIndex((candidate) => candidate.id === draggedTabId);
    return draggedIndex > router.tabs.indexOf(tab) ? 'before' : 'after';
  }

  function endDrag() {
    draggedTabId = null;
    overTabId = null;
  }

  function drop(event: DragEvent, target: Tab) {
    const movedId = draggedTabId;
    endDrag();
    if (movedId === null) return;
    event.preventDefault();
    router.move(movedId, router.tabs.indexOf(target));
  }

  // <-- Raccourcis : Ctrl+Tab, Ctrl+Maj+Tab, Ctrl+W -->
  function onKeydown(event: KeyboardEvent) {
    // <-- Une fenêtre modale cachée avec son onglet rendrait toute l'app inerte -->
    if (!event.ctrlKey || document.querySelector('dialog:modal')) return;
    if (event.key === 'Tab') {
      event.preventDefault();
      router.cycle(event.shiftKey ? -1 : 1);
    } else if (event.key.toLowerCase() === 'w') {
      event.preventDefault();
      router.close(router.activeTab.id);
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- Intercalaires du carnet : une languette de papier par onglet, au-dessus de la page -->
<div class="tab-bar">
  <div class="strip" bind:this={strip} onwheel={scrollSideways} role="tablist" aria-label="Onglets">
    {#each router.tabs as tab (tab.id)}
      {@const label = labelOf(tab)}
      {@const isActive = tab === router.activeTab}
      <div
        class="tab"
        class:is-active={isActive}
        class:is-asleep={!loadedTabIds.has(tab.id)}
        class:is-dragged={draggedTabId === tab.id}
        class:is-drop-before={dropSideOf(tab) === 'before'}
        class:is-drop-after={dropSideOf(tab) === 'after'}
        data-tab-id={tab.id}
        draggable="true"
        ondragstart={(event) => startDrag(event, tab)}
        ondragover={(event) => hover(event, tab)}
        ondragleave={() => (overTabId = overTabId === tab.id ? null : overTabId)}
        ondrop={(event) => drop(event, tab)}
        ondragend={endDrag}
        style:--tint={tintOf(tab)}
        style:--tilt={tiltOf(tab)}
        title={loadedTabIds.has(tab.id) ? label : `${label} (en veille, se recharge à l’ouverture)`}
        onauxclick={(event) => closeOnMiddleClick(event, tab)}
        role="presentation"
      >
        <button class="tab-open" type="button" role="tab" aria-selected={isActive} onclick={() => router.activate(tab.id)}>
          {#if tab.current.imageUrl}<img src={tab.current.imageUrl} alt="" loading="lazy" draggable="false" />{/if}
          <span class="tab-label">{label}</span>
        </button>
        <button class="tab-close" type="button" aria-label="Fermer {label}" onclick={() => router.close(tab.id)}>
          <Icon name="close" size={10} />
        </button>
      </div>
    {/each}
  </div>

  <div class="actions">
    <button class="action" class:is-active={isListOpen} type="button" title="Tous les onglets" onclick={() => (isListOpen = !isListOpen)}>
      <Icon name="rows" size={13} />
      <span class="count">{String(router.tabs.length).padStart(2, '0')}</span>
    </button>
    <button class="action" type="button" title="Fermer tous les onglets sauf le premier" onclick={() => router.closeOthers()}>
      <Icon name="close" size={11} /> Les autres
    </button>
  </div>

  {#if isListOpen}
    <TabList {labelOf} {loadedTabIds} onclose={() => (isListOpen = false)} />
  {/if}
</div>

<style>
  /* <-- Bande : le bord du carnet, où les intercalaires dépassent de la page --> */
  .tab-bar {
    position: relative;
    z-index: 3;
    display: flex;
    flex: none;
    align-items: flex-end;
    gap: var(--space3);
    padding: var(--space1) var(--space4) 0;
    border-bottom: var(--outline);
    background: var(--notebookDots), var(--colorMilk);
  }

  .strip {
    display: flex;
    flex: 1;
    align-items: flex-end;
    gap: 2px;
    min-width: 0;
    padding: 9px 6px 0 2px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  /* <-- Languette de papier pastel, contour à l'encre, posée de travers --> */
  .tab {
    position: relative;
    display: flex;
    flex: 0 1 190px;
    align-items: center;
    min-width: 112px;
    margin-bottom: -2px;
    border: var(--outline);
    border-bottom: 0;
    border-radius: var(--radiusSticker) var(--radiusSticker) 0 0;
    background: var(--tint);
    color: var(--textMain);
    transform: translateY(5px) rotate(var(--tilt));
    transform-origin: bottom center;
    transition: transform 0.25s var(--easeSpring);
  }

  .tab:hover {
    transform: translateY(1px) rotate(0deg);
  }

  /* <-- L'onglet affiché a la couleur de la page et s'y raccroche, la pastille fraise de la reliure en plus --> */
  .tab.is-active {
    z-index: 1;
    padding-bottom: 2px;
    background: var(--colorPaper);
    box-shadow: 3px -2px 0 var(--colorInk);
    transform: none;
  }

  .tab.is-active::before {
    content: '';
    position: absolute;
    top: -7px;
    left: 12px;
    width: 12px;
    height: 12px;
    border: var(--outline);
    border-radius: 50%;
    background: var(--colorStrawberry);
  }

  /* <-- Un bout de washi tape de la couleur de l'onglet, en haut de l'onglet affiché --> */
  .tab.is-active::after {
    content: '';
    position: absolute;
    top: -5px;
    right: 18px;
    width: 34px;
    height: 10px;
    background: var(--tint);
    opacity: 0.85;
    transform: rotate(4deg);
    pointer-events: none;
  }

  .tab.is-dragged {
    opacity: 0.45;
  }

  /* <-- Trait fraise à l'endroit où l'onglet glissé va se poser --> */
  .tab.is-drop-before {
    box-shadow: -4px 0 0 var(--colorStrawberry);
  }

  .tab.is-drop-after {
    box-shadow: 4px 0 0 var(--colorStrawberry);
  }

  .tab.is-asleep {
    border-style: dashed;
  }

  .tab.is-asleep .tab-label {
    opacity: 0.8;
  }

  .tab-open {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space2);
    min-width: 0;
    padding: 7px 2px 9px var(--space3);
    border: 0;
    background: none;
    cursor: pointer;
    font-size: var(--fontSizeSm);
    font-weight: 800;
    text-align: left;
  }

  .tab-open img {
    flex: none;
    width: 20px;
    height: 26px;
    border: var(--outlineThin);
    border-radius: 4px;
    object-fit: cover;
    transform: rotate(-4deg);
  }

  .tab-label {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .tab:not(.is-active) .tab-label {
    color: var(--textMain);
  }

  .tab-close {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    margin: 0 6px 2px 0;
    padding: 0;
    cursor: pointer;
    border: var(--outlineThin);
    border-radius: 50%;
    background: var(--colorPaper);
    color: var(--textMain);
    opacity: 0;
    transition: opacity var(--transitionFast), background var(--transitionFast);
  }

  .tab:hover .tab-close,
  .tab.is-active .tab-close,
  .tab-close:focus-visible {
    opacity: 1;
  }

  .tab-close:hover {
    background: var(--colorStrawberry);
  }

  /* <-- Boutons de la bande en autocollants --> */
  .actions {
    display: flex;
    flex: none;
    gap: var(--space2);
    padding-bottom: var(--space2);
  }

  .action {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px var(--space3);
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: var(--colorPaper);
    box-shadow: 2px 2px 0 var(--colorInk);
    color: var(--textMain);
    font-size: var(--fontSizeXs);
    font-weight: 800;
    cursor: pointer;
    transition: transform 0.2s var(--easeSpring), background var(--transitionFast);
  }

  .action:hover {
    background: var(--colorBlond);
    transform: rotate(-2deg);
  }

  .action.is-active {
    background: var(--colorStar);
  }

  .count {
    font-family: var(--fontFile);
  }
</style>
