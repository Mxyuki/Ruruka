<script lang="ts">
  import { fetchUserActivity } from '../../api/queries/activity';
  import { saveFavouriteOrder, type FavouriteGroup } from '../../api/queries/favourites';
  import { fetchUserProfile, toggleFollow, type TypeStatistics } from '../../api/queries/user';
  import ActivityFeed from '../../components/ActivityFeed.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import Icon from '../../components/Icon.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import MediaCard from '../../components/MediaCard.svelte';
  import Section from '../../components/Section.svelte';
  import ActivityGraph from './ActivityGraph.svelte';
  import FavouriteGrid from './FavouriteGrid.svelte';
  import { renderAniListMarkdown } from '../../lib/markdown';
  import { profileVideos } from './profileVideos';
  import { currentTabPage, type RouteParams } from '../../lib/router.svelte';
  import { aboutEditorPath, characterPath, staffPath, studioPath, userListPath, userSectionPath } from '../../lib/routes';
  import { session } from '../../state/session.svelte';
  import { toasts } from '../../state/toasts.svelte';

  let { params }: { params: RouteParams } = $props();

  const profile = $derived(fetchUserProfile(params.name ?? ''));
  const tabPage = currentTabPage();
  $effect(() => tabPage.describeWhenLoaded(profile, (user) => ({ title: user.name, imageUrl: user.avatar.medium })));
  const isViewer = $derived(session.viewer?.name === params.name);
  let isReordering = $state(false);
  let isFollowingOverride = $state<boolean | null>(null);
  const aboutCollapsedHeight = 360;
  let isAboutExpanded = $state(false);
  let aboutHeight = $state(0);
  const isAboutLong = $derived(aboutHeight > aboutCollapsedHeight);

  async function follow(userId: number, name: string) {
    try {
      isFollowingOverride = await toggleFollow(userId, name);
    } catch (error) {
      toasts.error(error, 'Impossible de modifier l’abonnement');
    }
  }

  // <-- Chaque dépôt est enregistré tout de suite ; en cas d'échec la grille revient à l'ordre d'avant -->
  async function saveOrder(group: FavouriteGroup, ids: number[]): Promise<boolean> {
    try {
      await saveFavouriteOrder(group, ids);
      return true;
    } catch (error) {
      toasts.error(error, 'Impossible d’enregistrer l’ordre des favoris');
      return false;
    }
  }

  function statTiles(stats: TypeStatistics, type: 'anime' | 'manga'): [string, string][] {
    const tiles: [string, string][] = [[type === 'anime' ? 'Anime' : 'Manga', stats.count.toLocaleString()]];
    if (type === 'anime') {
      tiles.push(['Jours de visionnage', ((stats.minutesWatched ?? 0) / 1440).toFixed(1)], ['Épisodes', (stats.episodesWatched ?? 0).toLocaleString('fr-FR')]);
    } else {
      tiles.push(['Chapitres', (stats.chaptersRead ?? 0).toLocaleString('fr-FR')], ['Tomes', (stats.volumesRead ?? 0).toLocaleString('fr-FR')]);
    }
    tiles.push(['Note moyenne', stats.meanScore ? stats.meanScore.toFixed(1) : '–']);
    return tiles;
  }
</script>

{#await profile}
  <LoadingState />
{:then user}
  {@const isFollowing = isFollowingOverride ?? user.isFollowing}
  <!-- Bannière en trame manga, nom posé dessus comme une étiquette -->
  <header class="banner" style:--banner={user.bannerImage ? `url('${user.bannerImage}')` : undefined} class:has-image={user.bannerImage}>
    <div class="identity">
      <img src={user.avatar.large} alt="" />
      <h1>{user.name}</h1>
      {#if !isViewer}
        <button class="btn" class:btn-primary={!isFollowing} type="button" onclick={() => follow(user.id, user.name)}>
          {isFollowing ? 'Suivi·e' : 'Suivre'}
        </button>
      {/if}
      <div class="links">
        <a class="btn btn-sm" href="#{userListPath(user.name, 'ANIME')}"><Icon name="tv" size={14} /> Liste d’anime</a>
        <a class="btn btn-sm" href="#{userListPath(user.name, 'MANGA')}"><Icon name="book" size={14} /> Liste de manga</a>
        <a class="btn btn-sm" href="#{userSectionPath(user.name, 'social')}"><Icon name="users" size={14} /> Social</a>
        <a class="btn btn-sm" href="#{userSectionPath(user.name, 'stats')}"><Icon name="grid" size={14} /> Stats</a>
        <a class="btn btn-sm" href="#{userSectionPath(user.name, 'reviews')}"><Icon name="edit" size={14} /> Critiques</a>
        {#if !isViewer}
          <a class="btn btn-sm btn-primary" href="#{userSectionPath(user.name, 'compare')}"><Icon name="search" size={14} /> Comparer nos carnets</a>
        {/if}
        <a class="btn btn-sm" href="https://anilist.co/user/{user.name}" target="_blank" rel="noopener noreferrer">Voir sur AniList</a>
      </div>
    </div>
  </header>

  <div class="page">
    {#if user.about || isViewer}
      <section class="about card" class:is-collapsible={isAboutLong} class:is-expanded={isAboutExpanded}>
        {#if isViewer}
          <a class="btn btn-sm edit" href="#{aboutEditorPath}">
            <Icon name="edit" size={14} />
            Modifier
          </a>
        {/if}
        {#if user.about}
          {#key user.about}
            <div class="rich-text" bind:clientHeight={aboutHeight} use:profileVideos>{@html renderAniListMarkdown(user.about)}</div>
          {/key}
        {:else}
          <p class="empty">Ton dossier est encore vierge. Écris quelques lignes pour te présenter aux autres détectives !</p>
        {/if}
        {#if isAboutLong}
          <button class="btn btn-ghost btn-sm toggle" type="button" onclick={() => (isAboutExpanded = !isAboutExpanded)}>
            {isAboutExpanded ? 'Voir moins' : 'Lire la suite'}
          </button>
        {/if}
      </section>
    {/if}

    <div class="stats">
      {#each [['anime', user.statistics.anime], ['manga', user.statistics.manga]] as const as [type, stats] (type)}
        <div class="card stat-group">
          {#each statTiles(stats, type) as [label, value] (label)}
            <div class="tile">
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          {/each}
        </div>
      {/each}
    </div>

    <div class="columns">
      <div>
        <Section title="Activité">
          <ActivityGraph userName={user.name} />
        </Section>

        {#if user.statistics.anime.genres.length}
          <Section title="Genres préférés">
            <div class="genres">
              {#each user.statistics.anime.genres as genre (genre.genre)}
                <a class="chip" href="#/search/anime?genre={encodeURIComponent(genre.genre)}">{genre.genre} <span class="faint">{genre.count}</span></a>
              {/each}
            </div>
          </Section>
        {/if}

        <!-- Réorganiser ses favoris : glisser une image sur une autre -->
        {#if isViewer}
          <div class="reorder">
            <button class="btn" class:btn-primary={isReordering} type="button" aria-pressed={isReordering} onclick={() => (isReordering = !isReordering)}>
              {isReordering ? 'Terminer' : 'Réorganiser mes favoris'}
            </button>
            {#if isReordering}<span class="faint">Glisse une image sur une autre : elle prend sa place.</span>{/if}
          </div>
        {/if}

        {#each [['Anime favoris', user.favourites.anime.nodes, 'anime'], ['Manga favoris', user.favourites.manga.nodes, 'manga']] as const as [title, nodes, group] (title)}
          {#if nodes.length}
            <Section {title}>
              <FavouriteGrid
                items={nodes}
                keyOf={(media) => media.id}
                minItemWidth={168}
                columnGap="var(--space5)"
                rowGap="var(--space6)"
                {isReordering}
                onreorder={(ids) => saveOrder(group, ids)}
              >
                {#snippet cell(media)}<MediaCard {media} />{/snippet}
              </FavouriteGrid>
            </Section>
          {/if}
        {/each}

        {#each [['Personnages favoris', user.favourites.characters.nodes, characterPath, 'character'], ['Créateurs favoris', user.favourites.staff.nodes, staffPath, 'staff']] as const as [title, nodes, pathFor, group] (title)}
          {#if nodes.length}
            <Section {title}>
              <FavouriteGrid
                items={nodes}
                keyOf={(person) => person.id}
                minItemWidth={96}
                columnGap="var(--space4)"
                rowGap="var(--space4)"
                {isReordering}
                onreorder={(ids) => saveOrder(group, ids)}
              >
                {#snippet cell(person)}
                  <a class="person" href="#{pathFor(person.id)}" title={person.name.userPreferred} style:--tilt="{((person.id * 37) % 5) - 2}deg">
                    <img src={person.image.medium} alt="" loading="lazy" />
                    <span>{person.name.userPreferred}</span>
                  </a>
                {/snippet}
              </FavouriteGrid>
            </Section>
          {/if}
        {/each}

        {#if user.favourites.studios.nodes.length}
          <Section title="Studios favoris">
            <div class="genres">
              {#each user.favourites.studios.nodes as studio (studio.id)}
                <a class="chip" href="#{studioPath(studio.id)}">{studio.name}</a>
              {/each}
            </div>
          </Section>
        {/if}
      </div>

      <aside>
        <Section title="Dernières nouvelles">
          <ActivityFeed load={(page) => fetchUserActivity(user.id, session.scoreFormat, page)} emptyMessage="Aucune nouvelle récente." />
        </Section>
      </aside>
    </div>
  </div>
{:catch error}
  <EmptyState title="Profil introuvable" message={error.message} />
{/await}

<style>
  .reorder {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space3);
    margin-bottom: var(--space5);
  }

  .banner {
    display: flex;
    align-items: flex-end;
    min-height: 220px;
    border-bottom: var(--outline);
    background: var(--screentone), var(--colorMauve);
  }

  .banner.has-image {
    background: var(--screentone), var(--banner) center / cover;
  }

  .identity {
    display: flex;
    align-items: flex-end;
    gap: var(--space4);
    width: 100%;
    max-width: var(--contentMaxWidth);
    margin: 0 auto;
    padding: var(--space5) clamp(24px, 3vw, 56px);
  }

  .identity img {
    width: 110px;
    height: 110px;
    margin-bottom: -40px;
    border: var(--outline);
    border-radius: var(--radiusSticker);
    box-shadow: var(--stickerShadow);
    object-fit: cover;
    transform: rotate(-4deg);
  }

  .identity h1 {
    padding: 2px 16px;
    border: var(--outline);
    border-radius: var(--radiusSticker);
    background: var(--colorPaper);
    box-shadow: var(--stickerShadow);
    font-size: var(--fontSizeXl);
  }

  /* <-- « Suivre » reste collé au nom ; les listes et le lien AniList partent tout à droite --> */
  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space2);
    margin-left: auto;
  }

  /* <-- Les présentations peuvent être très longues et pleines d'images : elles commencent repliées --> */
  .about {
    position: relative;
    margin-bottom: var(--space5);
    padding: var(--space4) var(--space5);
    overflow: hidden;
    color: var(--textSoft);
  }

  .about.is-collapsible {
    max-height: 360px;
    padding-bottom: var(--space6);
  }

  .about.is-expanded {
    max-height: none;
  }

  /* <-- Le bouton se pose par-dessus le texte : un float décalerait les blocs centrés vers la gauche --> */
  .edit {
    position: absolute;
    top: var(--space3);
    right: var(--space3);
    z-index: 1;
  }

  .empty {
    font-family: var(--fontHand);
    font-size: var(--fontSizeLg);
  }

  .about .toggle {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    width: 100%;
    border-radius: 0;
    background: linear-gradient(transparent, var(--colorPaper) 60%);
  }

  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(380px, 26vw, 470px);
    gap: var(--space6);
  }

  @media (max-width: 1180px) {
    .columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
    gap: var(--space4);
    margin-bottom: var(--space6);
  }

  .stat-group {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: var(--space4) 0;
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0 var(--space3);
    border-left: 1px solid var(--colorLine);
    text-align: center;
  }

  .tile:first-child {
    border-left: 0;
  }

  .tile strong {
    color: var(--textSoft);
    font-size: var(--fontSizeXl);
  }

  .tile span {
    color: var(--textFaint);
    font-size: var(--fontSizeXs);
    font-weight: 700;
    text-transform: uppercase;
  }

  .genres {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
  }

  /* <-- Chaque fiche garde la même petite inclinaison, comme les cartes d'anime --> */
  .person {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 5px 5px 8px;
    border: var(--outline);
    background: var(--colorPaper);
    box-shadow: var(--stickerShadow);
    font-size: var(--fontSizeXs);
    font-weight: 800;
    text-align: center;
    transform: rotate(var(--tilt));
    transition: transform 0.25s var(--easeSpring);
  }

  .person:hover {
    transform: rotate(0deg) scale(1.05);
  }

  .person img {
    width: 100%;
    aspect-ratio: 2 / 3;
    border: var(--outlineThin);
    object-fit: cover;
  }

  .person:hover span {
    color: var(--textSoft);
  }
</style>
