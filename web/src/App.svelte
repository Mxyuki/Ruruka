<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Backdrop from './components/Backdrop.svelte';
  import CaptureDialog from './components/capture/CaptureDialog.svelte';
  import EmptyState from './components/EmptyState.svelte';
  import LoadingState from './components/LoadingState.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import SkipWarningDialog from './components/SkipWarningDialog.svelte';
  import TitleBar from './components/TitleBar.svelte';
  import TabBar from './components/tabs/TabBar.svelte';
  import TabPane from './components/tabs/TabPane.svelte';
  import PageLinkMenu from './components/PageLinkMenu.svelte';
  import { anilistUrlForPath } from './components/pageLinks';
  import RateLimitNotice from './components/RateLimitNotice.svelte';
  import Toasts from './components/Toasts.svelte';
  import UpdateDialog from './components/UpdateDialog.svelte';
  import { invoke, on } from './lib/bridge';
  import { matchRoute, navigate, router, type TabLabel } from './lib/router.svelte';
  import { groupWatchPath, routes } from './lib/routes';
  import { installSparkles } from './lib/sparkle';
  import { installSpoilers } from './lib/spoilers';
  import SetupPage from './pages/setup/SetupPage.svelte';
  import { ffmpeg } from './state/ffmpeg.svelte';
  import { forYou } from './state/forYou.svelte';
  import { groupWatch } from './state/groupWatch.svelte';
  import { capture } from './state/capture.svelte';
  import { library } from './state/library.svelte';
  import { discordBrowsing } from './state/discordBrowsing.svelte';
  import { listFiling } from './state/listFiling.svelte';
  import { listRules } from './state/listRules.svelte';
  import { liveAbout } from './state/liveAbout.svelte';
  import { mediaList } from './state/mediaList.svelte';
  import { playback } from './state/playback.svelte';
  import { session } from './state/session.svelte';
  import { sharedWatches } from './state/sharedWatches.svelte';
  import { startTogether } from './state/startTogether.svelte';
  import { watchStream } from './state/watchStream.svelte';
  import { toasts } from './state/toasts.svelte';
  import { updates } from './state/updates.svelte';

  const maxLinkLabelLength = 80;
  // <-- Les pages restent dans l'ordre d'ouverture : réorganiser les onglets ne déplace pas leur page, qui perdrait son défilement -->
  const panesInOpeningOrder = $derived([...router.tabs].sort((first, second) => first.id - second.id));
  const loadedTabIds = $derived(router.loadedTabIds(session.settings?.loadedTabCount ?? 5));

  async function openOnAniList(path: string) {
    try {
      const url = await anilistUrlForPath(path);
      if (url) await invoke('shell.openUrl', { url });
    } catch (error) {
      toasts.error(error, 'Impossible d’ouvrir la page AniList');
    }
  }

  // <-- Le nouvel onglet se nomme sans rien demander à AniList : l'anime de ta liste, sinon le titre du lien, son élément « titre », ou son texte court -->
  function labelFromLink(link: Element, path: string): TabLabel | undefined {
    const listed = mediaList.entryFor(Number(path.match(/^\/media\/(\d+)/)?.[1]))?.media;
    if (listed) return { title: listed.title.userPreferred, imageUrl: listed.coverImage.medium };
    const titled = link.querySelector('[class*="title"]')?.textContent;
    const text = (link.getAttribute('title') || titled || link.textContent || '').trim().replace(/\s+/g, ' ');
    if (!text || text.length > maxLinkLabelLength) return undefined;
    return { title: text, imageUrl: link.querySelector('img')?.src ?? null };
  }

  // <-- Liens internes : clic dans l'onglet, clic molette dans un nouvel onglet, Ctrl+clic sur AniList (WebView2 enverrait sinon app.ruruka au navigateur) -->
  function followInternalLink(event: MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#/"]') : null;
    if (!link || event.defaultPrevented || event.button > 1) return;
    event.preventDefault();
    const path = decodeURI(link.getAttribute('href')?.slice(1) ?? '/');
    if (event.button === 1) router.openTab(path, labelFromLink(link, path));
    else if (event.ctrlKey || event.shiftKey) void openOnAniList(path);
    else navigate(path);
  }

  // <-- Lien ruruka:// (partagé ou bouton Discord) : la page s'ouvre au démarrage comme dans l'app déjà lancée ; n'importe quel site peut en ouvrir un, seules les pages connues passent -->
  async function openRurukaLink() {
    try {
      const path = await invoke('window.takeLink');
      if (!path) return;
      if (!matchRoute(routes, path)) throw new Error('ce lien ne mène à aucune page de Ruruka.');
      navigate(path);
    } catch (error) {
      toasts.error(error, 'Impossible d’ouvrir ce lien');
    }
  }

  // <-- Invitation Discord acceptée : rejoindre attend la session AniList, pour que l'hôte voie le bon pseudo -->
  async function joinFromDiscord() {
    if (session.status !== 'ready') return;
    try {
      const code = await invoke('discord.takeJoinCode');
      if (!code) return;
      await groupWatch.acceptInvite(code);
      navigate(groupWatchPath);
    } catch (error) {
      toasts.error(error, 'Impossible de rejoindre cette séance');
    }
  }

  onMount(() => {
    document.addEventListener('auxclick', followInternalLink);
    document.addEventListener('click', followInternalLink);
    library.init();
    playback.init();
    liveAbout.init();
    discordBrowsing.init();
    groupWatch.init();
    watchStream.init();
    startTogether.init();
    capture.init();
    ffmpeg.init();
    void session.init();
    void updates.check();
    // <-- Avant de quitter : la séance est prévenue, le profil repasse au repos, puis le host peut fermer -->
    on('window.closing', async () => {
      await groupWatch.leave();
      await liveAbout.publishIdle();
      await invoke('window.readyToQuit');
    });
    on('window.linkOpened', openRurukaLink);
    on('discord.joinRequested', joinFromDiscord);
    void openRurukaLink();
    const uninstallSparkles = installSparkles();
    const uninstallSpoilers = installSpoilers();
    return () => {
      document.removeEventListener('auxclick', followInternalLink);
      document.removeEventListener('click', followInternalLink);
      uninstallSparkles();
      uninstallSpoilers();
    };
  });

  // <-- Chargement de la liste et de la bibliothèque une fois connecté (hors suivi, sinon l'effet boucle) -->
  $effect(() => {
    if (session.status !== 'ready') return;
    untrack(() => {
      mediaList.load('ANIME').catch((error) => toasts.error(error, 'Impossible de charger ta liste d’anime'));
      void library.refresh();
      void forYou.refreshWeekly();
      sharedWatches.init();
      void joinFromDiscord();
    });
  });

  // <-- À chaque lecture de la liste : une diffusion qui commence ou se termine fait changer un dossier de liste -->
  $effect(() => {
    const loadTimes = [mediaList.loadedAt('ANIME'), mediaList.loadedAt('MANGA')];
    if (listRules.isEnabled && loadTimes.some((time) => time !== null)) untrack(() => void listFiling.followReleases());
  });
</script>

<Backdrop />

<div class="window">
  <TitleBar hasSpine={session.status === 'ready'} />

  <div class="content">
    {#if session.status === 'loading'}
      <LoadingState label="On ouvre le carnet…" />
    {:else if session.status === 'error'}
      <EmptyState title="Ruruka n’a pas pu démarrer" message={session.error ?? undefined} />
    {:else if session.status === 'setup'}
      <SetupPage />
    {:else}
      <div class="shell">
        <Sidebar />
        <div class="pages">
          {#if router.tabs.length > 1}
            <TabBar {loadedTabIds} />
          {/if}
          <main>
            {#each panesInOpeningOrder as tab (tab.id)}
              {#if loadedTabIds.has(tab.id)}
                <TabPane {tab} isShown={tab === router.activeTab} />
              {/if}
            {/each}
          </main>
        </div>
      </div>
      <SkipWarningDialog />
      <PageLinkMenu />
    {/if}
  </div>
</div>

{#if capture.offer}
  {#key capture.offer}
    <CaptureDialog offer={capture.offer} />
  {/key}
{/if}
<UpdateDialog />
<RateLimitNotice />
<Toasts />

<style>
  .window {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }

  .content {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .shell {
    display: grid;
    grid-template-columns: var(--sidebarWidth) minmax(0, 1fr);
    height: 100%;
  }

  .pages {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  main {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
</style>
