import type { MediaFormat, MediaListStatus, MediaStatus, MediaType } from '../api/types';
import { formatsByType } from './format';
import type { ListRule } from './listRules';

/** A family of ready-made lists, offered together. */
export interface ListRulePreset {
  title: string;
  note: string;
  /** Offered ticked: the suggested presets file every entry in a single list. */
  isSuggested: boolean;
  rules: ListRule[];
}

// <-- Les noms sont en anglais comme les listes d'AniList : c'est là-bas que les autres les lisent -->
const words: Record<MediaType, { current: string; repeating: string; releasing: string; finished: string }> = {
  ANIME: { current: 'Watching', repeating: 'Rewatching', releasing: 'Airing', finished: 'Aired' },
  MANGA: { current: 'Reading', repeating: 'Rereading', releasing: 'Publishing', finished: 'Finished' },
};

const formatNames: Partial<Record<MediaFormat, string>> = {
  TV: 'TV', TV_SHORT: 'TV Short', MOVIE: 'Movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Music',
  MANGA: 'Manga', NOVEL: 'Novel', ONE_SHOT: 'One Shot',
};

/** Ready-made lists for a type. The suggested ones cover every entry, so they can stand in for AniList's status lists. */
export function listRulePresets(type: MediaType): ListRulePreset[] {
  const { current, repeating, releasing, finished } = words[type];
  const rule = (listName: string, statuses: MediaListStatus[], conditions: Partial<ListRule> = {}): ListRule => ({
    type, listName, statuses, mediaStatuses: [], formats: [], genres: [], ...conditions,
  });
  const ongoing: MediaStatus[] = ['RELEASING', 'HIATUS'];
  const over: MediaStatus[] = ['FINISHED', 'CANCELLED'];
  return [
    {
      title: 'Selon la diffusion',
      note: 'Ce que tu suis et ce que tu prévois, séparés selon que la sortie est en cours, terminée ou à venir.',
      isSuggested: true,
      rules: [
        rule(`${current} [${releasing}]`, ['CURRENT'], { mediaStatuses: [...ongoing, 'NOT_YET_RELEASED'] }),
        rule(`${current} [${finished}]`, ['CURRENT'], { mediaStatuses: over }),
        rule(`Planning [${releasing}]`, ['PLANNING'], { mediaStatuses: ongoing }),
        rule(`Planning [${finished}]`, ['PLANNING'], { mediaStatuses: over }),
        rule('Planning [Upcoming]', ['PLANNING'], { mediaStatuses: ['NOT_YET_RELEASED'] }),
      ],
    },
    {
      title: 'Les autres statuts',
      note: 'Une liste pour chaque statut qui reste, sauf les résolus.',
      isSuggested: true,
      rules: [rule(repeating, ['REPEATING']), rule('Paused', ['PAUSED']), rule('Dropped', ['DROPPED'])],
    },
    {
      title: 'Résolus, par format',
      note: 'Tes dossiers résolus, une liste par format.',
      isSuggested: true,
      rules: formatsByType[type].map((format) => rule(`Completed [${formatNames[format]}]`, ['COMPLETED'], { formats: [format] })),
    },
    {
      title: 'Résolus, tous ensemble',
      note: 'Une seule liste, si tu ne veux pas les séparer par format. Avec les deux, un dossier résolu sera dans deux listes.',
      isSuggested: false,
      rules: [rule('Completed', ['COMPLETED'])],
    },
  ];
}
