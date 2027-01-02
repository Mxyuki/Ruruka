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

// <-- Sous le nom « Ruruka », une fiche montre son sujet puis ce qu'on y fait -->
const subjectStates: Record<string, string> = {
  media: 'Consulte sa fiche',
  character: 'Consulte un personnage',
  staff: 'Consulte un membre du staff',
  studio: 'Consulte un studio',
};

// <-- Les autres pages tiennent en une ligne, sans nom de page technique -->
const pageActivities: Record<string, string> = {
  '': 'Sur l’accueil',
  list: 'Parcourt sa liste',
  calendar: 'Regarde le calendrier',
  'for-you': 'Cherche son prochain anime',
  search: 'Explore le catalogue',
  people: 'Cherche un personnage',
  social: 'Lit les nouvelles de ses amis',
  activity: 'Lit une activité',
  notifications: 'Lit ses notifications',
  about: 'Écrit sa bio',
  'shared-watches': 'Range ses group watch',
  'group-watch': 'Prépare une séance',
  'list-filing': 'Range ses listes',
  releases: 'Cherche des épisodes',
  library: 'Range sa bibliothèque',
  settings: 'Dans les réglages',
};

/** What Discord shows for a page: the subject of a media, character, staff or studio page, else one line for the page. */
export function describePage(page: ShownPage): BrowsingActivity {
  const [kind = '', id] = page.path.split('?')[0]!.split('/').filter(Boolean);
  const state = subjectStates[kind];
  if (state && id) {
    const mediaId = kind === 'media' ? Number(id) || null : null;
    return { details: page.title, state, imageUrl: page.imageUrl, mediaId, isListening: false };
  }
  // <-- Le profil d'un autre reste anonyme : son pseudo n'a rien à faire sur ton statut Discord -->
  const details = kind === 'user' ? 'Consulte un profil' : (pageActivities[kind] ?? page.title);
  return { details, state: null, imageUrl: null, mediaId: null, isListening: false };
}

export const describeSong = (song: PlayingSong): BrowsingActivity => ({
  details: song.name,
  state: `${song.kindLabel} · ${song.animeTitle}`,
  imageUrl: song.coverUrl,
  mediaId: song.mediaId,
  isListening: true,
});
