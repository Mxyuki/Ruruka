import type { MediaSeason, MediaSummary } from '../../api/types';

export const seasonOrder: MediaSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

/** A season of a year; `season` null stands for the whole year. */
export interface SeasonPoint {
  season: MediaSeason | null;
  year: number;
}

/** Either bound may be open: « jusqu'à l'automne 1999 » has no start. */
export interface SeasonRange {
  from: SeasonPoint | null;
  to: SeasonPoint | null;
}

export const anySeason: SeasonRange = { from: null, to: null };

// <-- Une saison devient un rang (année × 4 + saison) ; sans saison connue, elle couvre toute l'année -->
const firstRank = ({ season, year }: SeasonPoint) => year * 4 + (season ? seasonOrder.indexOf(season) : 0);
const lastRank = ({ season, year }: SeasonPoint) => year * 4 + (season ? seasonOrder.indexOf(season) : 3);

export const isSeasonRangeSet = (range: SeasonRange) => Boolean(range.from || range.to);

/** True when the media aired within the range; one with no known year is left out once a bound is set. */
export function isInSeasonRange(media: Pick<MediaSummary, 'season' | 'seasonYear'>, range: SeasonRange): boolean {
  if (!isSeasonRangeSet(range)) return true;
  if (!media.seasonYear) return false;
  const aired = { season: media.season, year: media.seasonYear };
  if (range.from && lastRank(aired) < firstRank(range.from)) return false;
  if (range.to && firstRank(aired) > lastRank(range.to)) return false;
  return true;
}
