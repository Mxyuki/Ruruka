import { fetchMediaSiteUrl } from '../api/queries/media';
import { anilistUrlFor, rurukaShareUrl, userListPath } from '../lib/routes';
import { session } from '../state/session.svelte';

const mediaIdIn = (path: string) => path.match(/^\/media\/(\d+)/)?.[1];

// <-- « Mes anime » devient la liste du compte : chez quelqu'un d'autre, /list/anime montrerait la sienne -->
function publicPathFor(path: string): string {
  const ownListType = path.match(/^\/list\/(anime|manga)/)?.[1];
  if (!ownListType || !session.viewer) return path;
  return userListPath(session.viewer.name, ownListType === 'manga' ? 'MANGA' : 'ANIME');
}

/** Whether an in-app page has an anilist.co equivalent, without asking AniList. */
export function hasAniListPage(path: string): boolean {
  return Boolean(mediaIdIn(path)) || anilistUrlFor(publicPathFor(path)) !== null;
}

/** The anilist.co page of an in-app path; a media page asks AniList once for its address (cached). */
export async function anilistUrlForPath(path: string): Promise<string | null> {
  const mediaId = mediaIdIn(path);
  if (mediaId) return fetchMediaSiteUrl(Number(mediaId));
  return anilistUrlFor(publicPathFor(path));
}

/** The link to share for an in-app path: it opens in the other person's Ruruka, or on AniList without it. */
export async function rurukaUrlForPath(path: string): Promise<string> {
  const publicPath = publicPathFor(path);
  return rurukaShareUrl(publicPath, await anilistUrlForPath(publicPath));
}
