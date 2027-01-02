import type { Component } from 'svelte';
import type { MediaType } from '../api/types';
import { matchRoute, type RouteDefinition } from './router.svelte';

// <-- Chaque page reçoit `params` ; celles qui n'en ont pas besoin l'ignorent -->
const page = (load: () => Promise<{ default: Component<never> }>) => load as RouteDefinition['load'];

/** Pages load on first visit so startup only parses the shell and the current page. */
export const routes: RouteDefinition[] = [
  { pattern: '/', load: page(() => import('../pages/home/HomePage.svelte')), title: () => 'Accueil' },
  { pattern: '/list/:type', load: page(() => import('../pages/list/ListPage.svelte')), title: ({ type }) => (type === 'manga' ? 'Mes manga' : 'Mes anime') },
  { pattern: '/calendar', load: page(() => import('../pages/calendar/CalendarPage.svelte')), title: () => 'Calendrier' },
  { pattern: '/for-you', load: page(() => import('../pages/forYou/ForYouPage.svelte')), title: () => 'Pour toi' },
  { pattern: '/media/:id', load: page(() => import('../pages/media/MediaPage.svelte')), title: () => 'Dossier' },
  { pattern: '/search/:type', load: page(() => import('../pages/search/SearchPage.svelte')), title: () => 'Explorer' },
  { pattern: '/people', load: page(() => import('../pages/people/PeoplePage.svelte')), title: () => 'Personnes' },
  { pattern: '/character/:id', load: page(() => import('../pages/character/CharacterPage.svelte')), title: () => 'Personnage' },
  { pattern: '/staff/:id', load: page(() => import('../pages/staff/StaffPage.svelte')), title: () => 'Staff' },
  { pattern: '/studio/:id', load: page(() => import('../pages/studio/StudioPage.svelte')), title: () => 'Studio' },
  { pattern: '/social', load: page(() => import('../pages/social/SocialPage.svelte')), title: () => 'Amis' },
  { pattern: '/activity/:id', load: page(() => import('../pages/activity/ActivityPage.svelte')), title: () => 'Activité' },
  { pattern: '/notifications', load: page(() => import('../pages/notifications/NotificationsPage.svelte')), title: () => 'Nouvelles' },
  { pattern: '/user/:name', load: page(() => import('../pages/profile/ProfilePage.svelte')), title: ({ name = '' }) => name },
  { pattern: '/user/:name/social', load: page(() => import('../pages/profile/UserSocialPage.svelte')), title: ({ name = '' }) => `${name} · amis` },
  { pattern: '/user/:name/stats', load: page(() => import('../pages/profile/UserStatsPage.svelte')), title: ({ name = '' }) => `${name} · stats` },
  { pattern: '/user/:name/reviews', load: page(() => import('../pages/profile/UserReviewsPage.svelte')), title: ({ name = '' }) => `${name} · critiques` },
  { pattern: '/user/:name/compare', load: page(() => import('../pages/compare/ComparePage.svelte')), title: ({ name = '' }) => `Comparer avec ${name}` },
  { pattern: '/user/:name/list/:type', load: page(() => import('../pages/list/ListPage.svelte')), title: ({ name = '', type }) => `${name} · ${type === 'manga' ? 'manga' : 'anime'}` },
  { pattern: '/about/edit', load: page(() => import('../pages/profile/AboutEditorPage.svelte')), title: () => 'Ma bio' },
  { pattern: '/shared-watches', load: page(() => import('../pages/sharedWatches/SharedWatchesPage.svelte')), title: () => 'Group watch' },
  { pattern: '/group-watch', load: page(() => import('../pages/groupWatch/GroupWatchPage.svelte')), title: () => 'Séance' },
  { pattern: '/releases/:id', load: page(() => import('../pages/releases/ReleasesPage.svelte')), title: () => 'Recherche' },
  { pattern: '/list-filing', load: page(() => import('../pages/listFiling/ListFilingPage.svelte')), title: () => 'Rangement' },
  { pattern: '/library', load: page(() => import('../pages/library/LibraryPage.svelte')), title: () => 'Bibliothèque' },
  { pattern: '/settings', load: page(() => import('../pages/settings/SettingsPage.svelte')), title: () => 'Réglages' },
];

export const mediaPath = (id: number) => `/media/${id}`;
/** The results of the search site for an anime, or for one of its episodes. */
export const releasesPath = (mediaId: number, episode?: number) => `/releases/${mediaId}${episode === undefined ? '' : `?episode=${episode}`}`;
export const characterPath = (id: number) => `/character/${id}`;
export const staffPath = (id: number) => `/staff/${id}`;
export const studioPath = (id: number) => `/studio/${id}`;
/** With `replyId`, the page opens on that reply. */
export const activityPath = (id: number, replyId?: number) => `/activity/${id}${replyId ? `?reply=${replyId}` : ''}`;
export const userPath = (name: string) => `/user/${encodeURIComponent(name)}`;
type ProfileSection = 'social' | 'stats' | 'reviews' | 'compare';
export const userSectionPath = (name: string, section: ProfileSection) => `${userPath(name)}/${section}`;
export const userListPath = (name: string, type: MediaType) => `${userPath(name)}/list/${type === 'MANGA' ? 'manga' : 'anime'}`;
export const aboutEditorPath = '/about/edit';
export const groupWatchPath = '/group-watch';
export const listFilingPath = '/list-filing';
/** The settings tab holding the custom list rules. */
export const listRulesPath = '/settings?tab=lists';

const anilistLink = /^https?:\/\/anilist\.co\/(anime|manga|character|staff|studio|user|activity)\/([^/?#]+)/;

/** Maps an anilist.co URL to the matching in-app route, or null when there is none. */
export function internalPathFor(url: string): string | null {
  const match = url.match(anilistLink);
  if (!match) return null;
  const [, kind, id = ''] = match;
  if (kind === 'anime' || kind === 'manga') return `/media/${id}`;
  return `/${kind}/${id}`;
}

const anilistSite = 'https://anilist.co';
const shareSite = 'https://mxyuki.github.io/Ruruka/open/';

// <-- Explorer écrit « -Nom » pour un filtre exclu et « Nom:60 » pour un mot-clé à 60 % : AniList ne prend que les noms inclus -->
const includedPicks = (values: string[]) => values.filter((value) => !value.startsWith('-')).map((value) => value.replace(/:\d{1,3}$/, ''));

/** The anilist.co search matching Explorer's filters (`type` is "anime" or "manga"). */
function anilistSearchUrl(type: string, query: URLSearchParams): string {
  const anilistQuery = new URLSearchParams();
  const typedTitle = query.get('q');
  if (typedTitle) anilistQuery.set('search', typedTitle);
  for (const genre of includedPicks(query.getAll('genre'))) anilistQuery.append('genres', genre);
  for (const tag of includedPicks(query.getAll('tag'))) anilistQuery.append('tags', tag);
  for (const key of ['year', 'season', 'format', 'sort']) {
    const value = query.get(key);
    if (value) anilistQuery.set(key, value);
  }
  const status = query.get('status');
  if (status) anilistQuery.set(type === 'manga' ? 'publishing status' : 'airing status', status);
  // <-- URLSearchParams écrit les espaces « + » : « %20 » est lu partout comme un espace -->
  const search = anilistQuery.toString().replaceAll('+', '%20');
  return `${anilistSite}/search/${type}${search ? `?${search}` : ''}`;
}

/**
 * The anilist.co page matching an in-app path, or null when the page exists only in Ruruka.
 * Media pages are not handled here: their address needs the media type (see `fetchMediaSiteUrl`).
 */
export function anilistUrlFor(path: string): string | null {
  const [pathname = '', search = ''] = path.split('?');
  const [kind, id, section, listType] = pathname.split('/').filter(Boolean);
  if (!id) return kind === 'people' ? `${anilistSite}/search/characters` : null;
  if (kind === 'character' || kind === 'staff' || kind === 'studio' || kind === 'activity') return `${anilistSite}/${kind}/${id}`;
  if (kind === 'search') return anilistSearchUrl(id, new URLSearchParams(search));
  if (kind !== 'user') return null;
  if (section === 'social' || section === 'reviews') return `${anilistSite}/user/${id}/${section}`;
  if (section === 'stats') return `${anilistSite}/user/${id}/stats/anime/overview`;
  if (section === 'list') return `${anilistSite}/user/${id}/${listType === 'manga' ? 'mangalist' : 'animelist'}`;
  return `${anilistSite}/user/${id}`;
}

/** The label of a tab showing `path`, until its page names itself. */
export function defaultTitleFor(path: string): string {
  const match = matchRoute(routes, path);
  return match ? match.route.title(match.params) || 'Page' : 'Page introuvable';
}

/**
 * The address of `path` to send to someone: the page of Ruruka's site opens it in their Ruruka, or `anilistUrl` without it.
 * The results page of Explorer is dropped, so the link starts from the first results.
 */
export function rurukaShareUrl(path: string, anilistUrl: string | null): string {
  const [pathname = '/', search = ''] = path.split('?');
  const query = new URLSearchParams(search);
  query.delete('page');
  const shareQuery = new URLSearchParams({ to: `${pathname}${query.size ? `?${query}` : ''}` });
  if (anilistUrl) shareQuery.set('anilist', anilistUrl);
  return `${shareSite}?${shareQuery}`;
}
