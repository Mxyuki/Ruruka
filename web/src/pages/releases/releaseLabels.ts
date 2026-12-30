import type { ReleaseCodec, ReleaseLanguage, ReleaseSource } from '../../lib/bridge';
import type { ReleasePack } from './releasePacks';
import type { PlacedRelease } from './releaseTopic';

export const releaseLanguages: { language: ReleaseLanguage; label: string; hint: string }[] = [
  { language: 'french', label: 'VOSTFR', hint: 'Sous-titres français, ou VF quand le nom le dit' },
  { language: 'multi', label: 'Multi-sous-titres', hint: 'Plusieurs langues de sous-titres dans le même fichier' },
  { language: 'english', label: 'Anglais', hint: 'Sous-titres anglais' },
  { language: 'other', label: 'Autres', hint: 'Autres langues, ou sans sous-titres' },
];

export const sourceLabels: Record<ReleaseSource, string> = { remux: 'BD remux', bd: 'Blu-ray', web: 'Web', dvd: 'DVD', tv: 'TV' };
export const codecLabels: Record<ReleaseCodec, string> = { av1: 'AV1', hevc: 'HEVC', avc: 'H.264' };

const listFormatter = new Intl.ListFormat('fr', { type: 'conjunction' });

const formatSeasons = (seasons: number[]) => `${seasons.length > 1 ? 'Saisons' : 'Saison'} ${listFormatter.format(seasons.map(String))}`;

function describeEpisodes({ release, firstEpisode, lastEpisode, isPart }: PlacedRelease): string | null {
  if (firstEpisode === null) return isPart && release.details.isPart ? 'une partie' : null;
  return firstEpisode === lastEpisode ? `épisode ${firstEpisode}` : `épisodes ${firstEpisode} à ${lastEpisode}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a release holds: « Épisodes 1 à 12 », « Saisons 1 et 2 », « Intégrale »… */
export function describeContent(placed: PlacedRelease, isSingleWork: boolean): string {
  const { release, isOnTopic, isNumberedBySeason, isPart } = placed;
  const seasons = release.details.seasons.filter((season) => season > 0);
  const isSeasonWorthNaming = seasons.length > 1 || (seasons.length > 0 && (isNumberedBySeason || isPart));
  const parts = [isSeasonWorthNaming ? formatSeasons(seasons) : null, describeEpisodes(placed)].filter((part) => part !== null);
  if (parts.length) return capitalize(parts.join(' · '));
  if (!isOnTopic) return release.details.kind === 'extra' ? 'Bonus' : 'Lot';
  if (isPart) return 'Contenu à vérifier';
  return isSingleWork ? 'Version complète' : 'Intégrale';
}

/** « 28 / 28 épisodes », or « Saison 14 · 25 épisodes » when the pack counts in its own way. */
export function describePack({ episodes, details, isNumberedBySeason }: ReleasePack, episodeCount: number | null): string {
  const seasons = details.seasons.filter((season) => season > 0);
  const total = !isNumberedBySeason && episodeCount !== null && episodeCount >= episodes.length ? ` / ${episodeCount}` : '';
  const count = `${episodes.length}${total} épisode${episodes.length > 1 || total ? 's' : ''}`;
  return isNumberedBySeason && seasons.length ? `${formatSeasons(seasons)} · ${count}` : count;
}

/** [3, 7, 8, 9] → "3, 7 à 9". */
export function formatEpisodeNumbers(episodes: number[]): string {
  const ranges: [number, number][] = [];
  for (const episode of episodes) {
    const current = ranges.at(-1);
    if (current && current[1] === episode - 1) current[1] = episode;
    else ranges.push([episode, episode]);
  }
  return ranges.map(([first, last]) => (first === last ? String(first) : `${first} à ${last}`)).join(', ');
}
