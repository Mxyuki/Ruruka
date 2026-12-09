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
  { pattern: '/library', load: page(() => import('../pages/library/LibraryPage.svelte')), title: () => 'Bibliothèque' },
  { pattern: '/settings', load: page(() => import('../pages/settings/SettingsPage.svelte')), title: () => 'Réglages' },
];

export const mediaPath = (id: number) => `/media/${id}`;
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

/**
 * The anilist.co page matching an in-app path, or null when the page exists only in Ruruka.
 * Media pages are not handled here: their address needs the media type (see `fetchMediaSiteUrl`).
 */
export function anilistUrlFor(path: string): string | null {
  const [pathname = ''] = path.split('?');
  const [kind, id, section, listType] = pathname.split('/').filter(Boolean);
  if (!id) return kind === 'people' ? `${anilistSite}/search/characters` : null;
  if (kind === 'character' || kind === 'staff' || kind === 'studio' || kind === 'activity') return `${anilistSite}/${kind}/${id}`;
  if (kind === 'search') return `${anilistSite}/search/${id}`;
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
