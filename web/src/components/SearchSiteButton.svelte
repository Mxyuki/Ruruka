<script lang="ts">
  import { siteName } from '../lib/siteAddress';
  import { session } from '../state/session.svelte';
  import { siteSearch, type SearchedMedia } from '../state/siteSearch.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    media: SearchedMedia;
    /** Without it, the whole anime or manga is searched. */
    episode?: number;
    label?: string;
  }

  let { media, episode, label }: Props = $props();
</script>

<!-- Sans site de recherche dans les réglages, le bouton n'apparaît pas -->
{#if session.searchSite}
  <button class="search" class:has-label={label} type="button" title="Chercher sur {siteName(session.searchSite)}" onclick={() => siteSearch.open(media, episode)}>
    <Icon name="search" size={16} />
    {#if label}<span>{label}</span>{/if}
  </button>
{/if}

<style>
  .search {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px;
    border: 0;
    border-radius: var(--radiusSmall);
    background: none;
    color: var(--textSoft);
    cursor: pointer;
    transition: transform 0.2s var(--easeSpring);
  }

  .search:hover {
    transform: rotate(-6deg) scale(1.1);
  }

  .search.has-label {
    padding: 6px 16px;
    border: var(--outline);
    border-radius: var(--radiusPill);
    background: var(--colorPaper);
    box-shadow: 2px 2px 0 var(--colorInk);
    color: var(--textMain);
    font-size: var(--fontSizeSm);
    font-weight: 800;
  }
</style>
