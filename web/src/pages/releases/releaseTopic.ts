import type { FranchiseEntry, MediaDetails } from '../../api/queries/media';
import type { Release, ReleaseDetails } from '../../lib/bridge';
import { searchableName, seasonNamed } from '../../lib/searchSite';

const dayInSeconds = 86400;
/** Previews and leaks aside, nothing about an anime comes out much before its first broadcast. */
const earlyReleaseDays = 14;
const longRunningEpisodeCount = 100;
/** The lightest encodes still take more than this. */
const smallestBytesPerMinute = 2.5 * 1024 * 1024;
const usualEpisodeMinutes = 24;

/** What tells the releases of an anime from those of its other seasons, films and namesakes. */
interface ReleaseTopic {
  /** A release about this anime has all the words of one of them. */
  names: string[];
  /** Those that no earlier season shares: they tell the season without its number. */
  ownNames: string[];
  /** Titles of the rest of the franchise: a release naming one is about that one. */
  relatedNames: string[];
  /** Null when its releases may number the season in any way. */
  season: number | null;
  episodeCount: number | null;
  /** Episodes of the earlier seasons, for teams that keep counting from one season to the next. */
  earlierEpisodeCount: number;
  /** Unix seconds; null when AniList doesn't know the date. */
  startsAt: number | null;
  /** A lighter release can't hold the whole anime. */
  smallestWholeBytes: number;
  isLongRunning: boolean;
  /** A film or a one-shot: a release holds the whole thing. */
  isSingleWork: boolean;
  /** The anime is itself an arc or a part of a season: a release naming one can hold all of it. */
  isPartOfSeason: boolean;
  acceptsExtras: boolean;
}

/** A release seen from an anime: whether it is about it, and its episodes numbered from 1 for that season. */
export interface PlacedRelease {
  release: Release;
  isOnTopic: boolean;
  firstEpisode: number | null;
  lastEpisode: number | null;
  /** What its file names add to the episode numbers, for a team that keeps counting from the season before. */
  episodeOffset: number;
  /** Its episode numbers are those of the season it names, not this anime's. */
  isNumberedBySeason: boolean;
  /** Doesn't hold the whole anime, though it doesn't say which episodes it holds. */
  isPart: boolean;
  /** Words before the episode number that aren't the anime's: another title, an arc, a recut… */
  otherWords: string;
}

type Titled = Pick<FranchiseEntry, 'title'>;

const wordsOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const namesOf = ({ title }: Titled) => [title.romaji, title.english].filter((name): name is string => Boolean(name)).map((name) => searchableName(name).toLowerCase());
const includesName = (words: string, name: string) => ` ${words} `.includes(` ${name} `);

function startOf({ startDate }: MediaDetails): number | null {
  if (!startDate.year) return null;
  return Date.UTC(startDate.year, (startDate.month ?? 1) - 1, startDate.day ?? 1) / 1000;
}

function seasonIn(media: MediaDetails, hasPrequel: boolean, isLongRunning: boolean): number | null {
  const named = seasonNamed(media.title);
  if (named !== null) return named;
  if (!hasPrequel) return isLongRunning ? null : 1;
  // <-- « Chihayafuru 2 » : un chiffre final n'est une saison que si une autre la précède -->
  const finalDigit = namesOf(media).map((name) => name.match(/\s([2-9])$/)?.[1]).find(Boolean);
  return finalDigit ? Number(finalDigit) : null;
}

export function topicOf(media: MediaDetails, franchise: FranchiseEntry[]): ReleaseTopic {
  const names = [...new Set([...namesOf(media), ...media.synonyms.map((name) => searchableName(name).toLowerCase())])].filter(Boolean);
  const prequels = franchise.filter((entry) => entry.isPrequel);
  const prequelNames = prequels.flatMap(namesOf);
  const isLongRunning = (media.episodes ?? Infinity) > longRunningEpisodeCount;
  const season = seasonIn(media, prequels.length > 0, isLongRunning);
  return {
    names,
    ownNames: names.filter((name) => !prequelNames.some((earlier) => includesName(earlier, name))),
    relatedNames: franchise.flatMap(namesOf).filter((related) => related && !names.some((name) => includesName(name, related))),
    season,
    episodeCount: media.episodes,
    earlierEpisodeCount: prequels.filter(({ format }) => format === 'TV' || format === 'ONA').reduce((total, { episodes }) => total + (episodes ?? 0), 0),
    startsAt: startOf(media),
    smallestWholeBytes: (media.episodes ?? 0) * (media.duration ?? usualEpisodeMinutes) * smallestBytesPerMinute,
    isLongRunning,
    isSingleWork: media.format === 'MOVIE' || media.episodes === 1,
    isPartOfSeason: (season === null && prequels.length > 0) || [media.title.romaji, media.title.english].some((title) => title && /\b(?:part|cour|arc)\b/i.test(title)),
    acceptsExtras: media.format !== 'TV' && media.format !== 'TV_SHORT',
  };
}

// <-- Les sites trouvent aussi les mots qui commencent pareil (« NA » ramène « NAOKI ») : ici le mot entier doit y être -->
function hasEveryWord(words: string, name: string): boolean {
  const present = words.split(' ');
  const isPresent = (word: string) => present.includes(word) || (word.length > 3 && present.some((candidate) => candidate.startsWith(word)));
  return name.split(' ').every((word) => (word.length === 1 && !/\d/.test(word)) || isPresent(word));
}

// <-- « S1 + film » ou « Saisons 1 à 3 » : une collection cite forcément le reste de la franchise -->
const isCollection = ({ name, details }: Release) => details.seasons.length > 1 || /[+&]\s?(?:OVA|OAV|movie|film|special)/i.test(name);

// <-- Les remontages (« One Piece Kai ») ont leurs propres numéros, sauf si l'anime cherché en est un -->
const recutWords = ['kai', 'henshu', 'henshū'];
const isRecut = (words: string, names: string[]) => recutWords.some((recut) => includesName(words, recut) && !names.some((name) => includesName(name, recut)));

function isAboutTopic(release: Release, words: string, topic: ReleaseTopic): boolean {
  const { kind, seasons } = release.details;
  const isOtherSeason = topic.season !== null && seasons.some((season) => season > 0) && !seasons.includes(topic.season);
  if (topic.startsAt !== null && release.publishedAt < topic.startsAt - earlyReleaseDays * dayInSeconds) return false;
  if (kind === 'extra' && !topic.acceptsExtras) return false;
  if (topic.isSingleWork && (kind === 'episode' || seasons.some((season) => season > 0))) return false;
  if (isOtherSeason || isRecut(words, topic.names) || !topic.names.some((name) => hasEveryWord(words, name))) return false;
  return isCollection(release) || !topic.relatedNames.some((related) => includesName(words, related));
}

/** Whether episode 5 of the release is this season's; without a clue, a release is about the first season. */
function isSeasonClear({ seasons }: ReleaseDetails, words: string, topic: ReleaseTopic): boolean {
  if (topic.season !== null && seasons.includes(topic.season)) return true;
  if (topic.isLongRunning || topic.ownNames.some((name) => hasEveryWord(words, name))) return true;
  return topic.season === null && seasons.length > 0;
}

/** How many episodes to subtract so the release counts from this season's first one; null when it holds none of them. */
function episodeShift(first: number, last: number, isClear: boolean, { episodeCount, earlierEpisodeCount }: ReleaseTopic): number | null {
  if (isClear && first <= (episodeCount ?? Infinity)) return 0;
  const reachesSeason = last > earlierEpisodeCount && first <= earlierEpisodeCount + (episodeCount ?? Infinity);
  return earlierEpisodeCount > 0 && reachesSeason ? earlierEpisodeCount : null;
}

const numberingWord = /^(?:s\d+(?:e\d*)?|e|ep|eps|episode|season|saison|\d+(?:st|nd|rd|th)?)$/;

// <-- « S02E02 », « 2nd Season - 02 » : le numéro de l'épisode est celui que son nom annonce, pas celui de la saison -->
function beforeEpisodeNumber({ name, details }: Release): string {
  if (details.firstEpisode === null) return name;
  const number = `0*${details.firstEpisode}(?!\\d|st|nd|rd|th)`;
  const announced = name.search(new RegExp(`(?<=\\b(?:S\\d+\\s?E|ep?|episode)[\\s.]?|[-–#[]\\s?)${number}`, 'i'));
  const position = announced >= 0 ? announced : name.search(new RegExp(`(?<!\\d)${number}`, 'i'));
  return position >= 0 ? name.slice(0, position) : name;
}

/** The title an episode's release gives itself: "[Team] One.Piece.S14E16.1080p" → "One Piece S14". */
export function titleIn(release: Release): string {
  return beforeEpisodeNumber(release)
    .replace(/^\s*\[[^\]]*\]/, '')
    .replace(/[._]+/g, ' ')
    .replace(/(?:(?<=\bS\d+)E|\b(?:ep?|[eé]pisode))\s*$/i, '')
    .replace(/[\s\-–#([]+$/, '')
    .trim();
}

function otherWordsIn(release: Release, topic: ReleaseTopic): string {
  const { details } = release;
  if (details.firstEpisode === null) return '';
  const title = beforeEpisodeNumber(release);
  const expected = new Set([...topic.names, wordsOf(details.team ?? '')].flatMap((known) => known.split(' ')));
  return wordsOf(title).split(' ').filter((word) => !expected.has(word) && !numberingWord.test(word)).join(' ');
}

export function placeRelease(release: Release, topic: ReleaseTopic): PlacedRelease {
  const { details } = release;
  const { firstEpisode, lastEpisode, seasons } = details;
  const words = wordsOf(release.name);
  const isSlice = topic.isLongRunning || release.sizeBytes < topic.smallestWholeBytes;
  const elsewhere = {
    release,
    isOnTopic: false,
    firstEpisode,
    lastEpisode,
    episodeOffset: 0,
    isNumberedBySeason: true,
    isPart: (details.isPart && !topic.isPartOfSeason) || (firstEpisode === null && isSlice),
    otherWords: otherWordsIn(release, topic),
  };
  if (!isAboutTopic(release, words, topic)) return elsewhere;

  // <-- Une série fleuve n'a qu'une fiche : « S14E16 » n'y est pas l'épisode 16 -->
  if (topic.isLongRunning && seasons.some((season) => season > 1)) return { ...elsewhere, isOnTopic: true };
  const onTopic = { ...elsewhere, isOnTopic: true, isNumberedBySeason: false };
  const isClear = isSeasonClear(details, words, topic);
  if (firstEpisode === null || lastEpisode === null) return isClear ? onTopic : elsewhere;
  const shift = episodeShift(firstEpisode, lastEpisode, isClear, topic);
  if (shift === null) return elsewhere;
  return { ...onTopic, firstEpisode: Math.max(1, firstEpisode - shift), lastEpisode: lastEpisode - shift, episodeOffset: shift };
}
