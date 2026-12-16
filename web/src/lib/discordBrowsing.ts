import type { BrowsingActivity } from './bridge';

/** The tab entry shown: its address, and the name and image the page gave it. */
export interface ShownPage {
  path: string;
  title: string;
  imageUrl: string | null;
}

/** A song playing in « La bande-son ». */
export interface PlayingSong {
  name: string;
  /** « OP 1 », « ED 2 », « Insert ». */
  kindLabel: string;
  animeTitle: string;
  coverUrl: string | null;
  mediaId: number;
}

const inRuruka = 'Dans Ruruka';

const subjectStates: Record<string, string> = {
  media: 'Feuillette son dossier',
  character: 'Enquête sur un personnage',
  staff: 'Enquête sur une personne',
  studio: 'Enquête sur un studio',
};

/** What Discord shows for a page: the subject of a media, character, staff or studio page, else the page's name. */
export function describePage(page: ShownPage): BrowsingActivity {
  const [kind, id] = page.path.split('?')[0]!.split('/').filter(Boolean);
  const state = kind ? subjectStates[kind] : undefined;
  if (state && id) {
    const mediaId = kind === 'media' ? Number(id) || null : null;
    return { details: page.title, state, imageUrl: page.imageUrl, mediaId, isListening: false };
  }
  // <-- Le profil d'un autre reste anonyme : son pseudo n'a rien à faire sur ton statut Discord -->
  if (kind === 'user') return { details: inRuruka, state: 'Consulte un profil AniList', imageUrl: null, mediaId: null, isListening: false };
  return { details: inRuruka, state: page.title, imageUrl: null, mediaId: null, isListening: false };
}

export const describeSong = (song: PlayingSong): BrowsingActivity => ({
  details: song.name,
  state: `${song.kindLabel} · ${song.animeTitle}`,
  imageUrl: song.coverUrl,
  mediaId: song.mediaId,
  isListening: true,
});
