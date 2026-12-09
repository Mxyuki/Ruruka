<script lang="ts">
  import { router, type Tab } from '../../lib/router.svelte';
  import Icon from '../Icon.svelte';

  interface Props {
    labelOf: (tab: Tab) => string;
    loadedTabIds: Set<number>;
    onclose: () => void;
  }

  let { labelOf, loadedTabIds, onclose }: Props = $props();

  /** From this many tabs on, a filter helps find one by name. */
  const filterFromCount = 7;

  let filter = $state('');
  let panel = $state<HTMLElement>();

  const shownTabs = $derived.by(() => {
    const words = filter.trim().toLowerCase();
    return words ? router.tabs.filter((tab) => labelOf(tab).toLowerCase().includes(words)) : router.tabs;
  });

  function open(tab: Tab) {
    router.activate(tab.id);
    onclose();
  }

  // <-- Un clic ailleurs ou Échap ferme la liste -->
  function closeOnOutsideClick(event: MouseEvent) {
    const target = event.target;
    if (target instanceof Element && (panel?.contains(target) || target.closest('.tab-bar .action'))) return;
    onclose();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') onclose();
    if (event.key === 'Enter' && shownTabs[0]) open(shownTabs[0]);
  }
</script>

<svelte:window onmousedown={closeOnOutsideClick} />

<!-- Liste de tous les onglets, pour s'y retrouver quand il y en a beaucoup -->
<div class="tab-list card" bind:this={panel} role="dialog" aria-label="Tous les onglets" tabindex="-1" onkeydown={onKeydown}>
  {#if router.tabs.length >= filterFromCount}
    <!-- svelte-ignore a11y_autofocus -->
    <input class="input filter" type="search" placeholder="Chercher un onglet…" bind:value={filter} autofocus />
  {/if}
  <ul>
    {#each shownTabs as tab (tab.id)}
      {@const label = labelOf(tab)}
      <li class:is-active={tab === router.activeTab}>
        <button class="row" type="button" onclick={() => open(tab)}>
          {#if tab.current.imageUrl}
            <img src={tab.current.imageUrl} alt="" loading="lazy" />
          {:else}
            <span class="no-image"></span>
          {/if}
          <span class="label">{label}</span>
          {#if !loadedTabIds.has(tab.id)}<span class="asleep">en veille</span>{/if}
        </button>
        <button class="close" type="button" aria-label="Fermer {label}" onclick={() => router.close(tab.id)}>
          <Icon name="close" size={10} />
        </button>
      </li>
    {:else}
      <li class="empty">Aucun onglet de ce nom.</li>
    {/each}
  </ul>
</div>

<style>
  .tab-list {
    position: absolute;
    top: calc(100% + var(--space1));
    right: var(--space3);
    display: flex;
    flex-direction: column;
    gap: var(--space2);
    width: min(360px, 90vw);
    max-height: min(480px, 70vh);
    padding: var(--space2);
    box-shadow: var(--stickerShadow);
  }

  .filter {
    flex: none;
  }

  ul {
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    border-radius: var(--radiusSmall);
  }

  li:hover {
    background: var(--colorMauveSoft);
  }

  li.is-active {
    background: var(--colorBlond);
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space2);
    min-width: 0;
    padding: 5px var(--space2);
    font-size: var(--fontSizeSm);
    font-weight: 700;
    text-align: left;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .row img,
  .no-image {
    flex: none;
    width: 22px;
    height: 30px;
    border: var(--outlineThin);
    border-radius: 4px;
    object-fit: cover;
  }

  .no-image {
    background: var(--screentone), var(--colorSunken);
  }

  .label {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .asleep {
    flex: none;
    color: var(--textFaint);
    font-family: var(--fontHand);
    font-size: var(--fontSizeSm);
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    margin-right: var(--space1);
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    border-radius: 50%;
    color: var(--textFaint);
  }

  .close:hover {
    background: var(--colorStrawberry);
    color: var(--textMain);
  }

  .empty {
    padding: var(--space2);
    color: var(--textFaint);
    font-family: var(--fontHand);
  }
</style>
