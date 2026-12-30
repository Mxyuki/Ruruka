import type { ReleaseCodec, ReleaseDetails, ReleaseSource } from '../../lib/bridge';
import type { PlacedRelease } from './releaseTopic';

const sourceRanks: Record<ReleaseSource, number> = { remux: 5, bd: 4, web: 3, dvd: 2, tv: 1 };
const codecRanks: Record<ReleaseCodec, number> = { av1: 3, hevc: 2, avc: 1 };

/** Single episodes of one team in one quality, put back together. */
export interface ReleasePack {
  key: string;
  /** Team, quality and language, the same for every episode. */
  details: ReleaseDetails;
  /** Its episode numbers are those of the season it names. */
  isNumberedBySeason: boolean;
  /** One release per episode, in order. */
  episodes: PlacedRelease[];
  sizeBytes: number;
  /** Episodes nobody shares any more. */
  deadCount: number;
  /** Seeders of its least shared episode, dead ones aside: the pack comes no faster than that. */
  fewestSeeders: number;
  /** Unix seconds, for its most recent episode. */
  latestAt: number;
}

interface SortedReleases {
  batches: PlacedRelease[];
  packs: ReleasePack[];
}

const rank = (isTrue: boolean) => (isTrue ? 1 : 0);

// <-- Meilleure image d'abord, puis meilleur encodage ; un doublage seul passe après les versions sous-titrées -->
const qualityRanks = ({ isDubOnly, resolution, source, codec }: ReleaseDetails) => [
  rank(!isDubOnly),
  resolution ?? 0,
  source ? sourceRanks[source] : 0,
  codec ? codecRanks[codec] : 0,
];

/** Highest ranks first, the earliest one deciding. */
function byRanks<T>(ranksOf: (item: T) => number[]): (a: T, b: T) => number {
  return (a, b) => {
    const ranksOfB = ranksOf(b);
    for (const [index, value] of ranksOf(a).entries()) {
      const difference = (ranksOfB[index] ?? 0) - value;
      if (difference) return difference;
    }
    return 0;
  };
}

const lengthOf = ({ firstEpisode, lastEpisode }: PlacedRelease) => (firstEpisode === null || lastEpisode === null ? 0 : lastEpisode - firstEpisode + 1);

/** 2 for a batch holding every episode, 1 for some of them, 0 when its name leaves a doubt. */
function completeness(placed: PlacedRelease, episodeCount: number | null): number {
  if (placed.firstEpisode === null) return placed.isPart ? 0 : 2;
  return episodeCount !== null && placed.firstEpisode <= 1 && lengthOf(placed) >= episodeCount ? 2 : 1;
}

// <-- Un fichier sans aucune source ne se télécharge pas : il passe après tous les autres -->
const batchRanks = (episodeCount: number | null) => (placed: PlacedRelease) => [
  rank(placed.release.seeders > 0),
  completeness(placed, episodeCount),
  ...qualityRanks(placed.release.details),
  completeness(placed, episodeCount) === 1 ? lengthOf(placed) : 0,
  placed.release.seeders,
  placed.release.publishedAt,
];

const packRanks = ({ episodes, deadCount, details, fewestSeeders, latestAt }: ReleasePack) => [
  episodes.length - deadCount,
  ...qualityRanks(details),
  fewestSeeders,
  latestAt,
];

// <-- De deux fichiers du même épisode, on garde le corrigé (v2), puis le plus partagé -->
const versionRanks = ({ release }: PlacedRelease) => [rank(release.seeders > 0), release.details.version, release.seeders, release.publishedAt];

export const isSingleEpisode = ({ release, firstEpisode }: PlacedRelease) => release.details.kind !== 'batch' && firstEpisode !== null;

// <-- La numérotation compte aussi : « 05 » et « 33 » pour le même épisode ne vont pas dans le même dossier -->
function packKey({ release, episodeOffset, isNumberedBySeason, otherWords }: PlacedRelease): string {
  const { team, resolution, source, codec, language, isDubOnly, seasons } = release.details;
  const season = isNumberedBySeason ? seasons.join('+') : '';
  return [team?.toLowerCase(), resolution, source, codec, language, isDubOnly, season, episodeOffset, otherWords].join('|');
}

function toPack(key: string, candidates: PlacedRelease[]): ReleasePack {
  const kept = new Map<number, PlacedRelease>();
  for (const placed of candidates.sort(byRanks(versionRanks))) {
    if (placed.firstEpisode !== null && !kept.has(placed.firstEpisode)) kept.set(placed.firstEpisode, placed);
  }
  const episodes = [...kept.values()].sort((a, b) => (a.firstEpisode ?? 0) - (b.firstEpisode ?? 0));
  const releases = episodes.map(({ release }) => release);
  const aliveSeeders = releases.map((release) => release.seeders).filter(Boolean);
  return {
    key,
    details: releases[0]!.details,
    isNumberedBySeason: episodes.some((placed) => placed.isNumberedBySeason),
    episodes,
    sizeBytes: releases.reduce((total, release) => total + release.sizeBytes, 0),
    deadCount: releases.length - aliveSeeders.length,
    fewestSeeders: aliveSeeders.length ? Math.min(...aliveSeeders) : 0,
    latestAt: Math.max(...releases.map((release) => release.publishedAt)),
  };
}

/** Batches from the best quality to the lowest, then packs from the most episodes to the fewest. */
export function sortReleases(placed: PlacedRelease[], episodeCount: number | null): SortedReleases {
  const singles = new Map<string, PlacedRelease[]>();
  for (const candidate of placed.filter(isSingleEpisode)) {
    const key = packKey(candidate);
    singles.set(key, [...(singles.get(key) ?? []), candidate]);
  }
  return {
    batches: placed.filter((candidate) => !isSingleEpisode(candidate)).sort(byRanks(batchRanks(episodeCount))),
    packs: [...singles].map(([key, candidates]) => toPack(key, candidates)).sort(byRanks(packRanks)),
  };
}

/** The releases holding one episode, best quality first, whether alone or in a batch. */
export function releasesOfEpisode(placed: PlacedRelease[], episode: number): PlacedRelease[] {
  return placed
    .filter(({ firstEpisode, lastEpisode, isNumberedBySeason }) => !isNumberedBySeason && firstEpisode !== null && lastEpisode !== null && firstEpisode <= episode && episode <= lastEpisode)
    .sort(byRanks(({ release }) => [rank(release.seeders > 0), ...qualityRanks(release.details), release.seeders, release.publishedAt]));
}

/** Episodes a pack lacks to be complete. */
export function missingEpisodes(pack: ReleasePack, episodeCount: number | null): number[] {
  const held = new Set(pack.episodes.map((placed) => placed.firstEpisode));
  return Array.from({ length: episodeCount ?? 0 }, (_, index) => index + 1).filter((episode) => !held.has(episode));
}
