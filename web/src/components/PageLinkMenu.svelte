<script lang="ts">
  import { flushSync } from 'svelte';
  import { router } from '../lib/router.svelte';
  import { toasts } from '../state/toasts.svelte';
  import Icon from './Icon.svelte';
  import { anilistUrlForPath, hasAniListPage, rurukaUrlForPath } from './pageLinks';

  const edgeMargin = 8;
  const editableTargets = 'input, textarea, select, [contenteditable="true"]';

  let menu = $state<HTMLElement>();
  /** The page the menu copies: the link under the pointer, else the page shown. */
  let targetPath = $state('/');
  let isOnLink = $state(false);
  const canCopyAniList = $derived(hasAniListPage(targetPath));

  // <-- Clic droit : le lien sous la souris, sinon la page ouverte ; les champs de saisie gardent leur clic droit -->
  function open(event: MouseEvent) {
    const target = event.target instanceof Element ? event.target : null;
    if (!menu || !target || event.defaultPrevented || target.closest(editableTargets)) return;
    event.preventDefault();
    const link = target.closest('a[href^="#/"]');
    isOnLink = Boolean(link);
    targetPath = link ? decodeURI(link.getAttribute('href')?.slice(1) ?? '/') : router.path;
    flushSync();
    if (menu.matches(':popover-open')) menu.hidePopover();
    menu.showPopover();
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(event.clientX, window.innerWidth - box.width - edgeMargin)}px`;
    menu.style.top = `${Math.min(event.clientY, window.innerHeight - box.height - edgeMargin)}px`;
  }

  async function copy(readUrl: () => Promise<string | null>, confirmation: string) {
    menu?.hidePopover();
    try {
      const url = await readUrl();
      if (!url) return;
      await navigator.clipboard.writeText(url);
      toasts.success(confirmation);
    } catch (error) {
      toasts.error(error, 'Impossible de copier ce lien');
    }
  }
</script>

<svelte:document oncontextmenu={open} />

<div class="menu" popover="auto" bind:this={menu}>
  <p class="note-label">{isOnLink ? 'Ce lien' : 'Cette page'}</p>
  <button class="item" type="button" onclick={() => copy(() => rurukaUrlForPath(targetPath), 'Lien Ruruka copié : il s’ouvre dans Ruruka, ou sur AniList sans.')}>
    <Icon name="share" size={14} /> Copier le lien Ruruka
  </button>
  {#if canCopyAniList}
    <button class="item" type="button" onclick={() => copy(() => anilistUrlForPath(targetPath), 'Lien AniList copié !')}>
      <Icon name="external" size={14} /> Copier le lien AniList
    </button>
  {/if}
</div>

<style>
  /* <-- Fiche de carnet posée sous la souris --> */
  .menu {
    position: fixed;
    inset: auto;
    min-width: 200px;
    margin: 0;
    padding: var(--space1);
    border: var(--outline);
    border-radius: var(--radiusSmall);
    background: var(--colorPaper);
    box-shadow: var(--stickerShadow);
    color: var(--textMain);
  }

  p {
    margin: 0;
    padding: var(--space1) var(--space2) 0;
  }

  .item {
    display: flex;
    align-items: center;
    gap: var(--space2);
    width: 100%;
    padding: 6px var(--space2);
    border: 0;
    border-radius: var(--radiusSmall);
    background: none;
    color: inherit;
    cursor: pointer;
    font-size: var(--fontSizeSm);
    font-weight: 700;
    text-align: left;
  }

  .item:hover,
  .item:focus-visible {
    background: var(--colorMauveSoft);
  }
</style>
