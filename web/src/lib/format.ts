import type { FuzzyDate, MediaFormat, MediaListStatus, MediaSeason, MediaStatus, MediaSummary, MediaType, ScoreFormat } from '../api/types';

const enumAcronyms = new Set(['TV', 'OVA', 'ONA']);
const enumLabels: Record<string, string> = {
  NOVEL: 'Light novel', TV_SHORT: 'TV court', NOT_YET_RELEASED: 'Pas encore sorti', FINISHED: 'Terminé', RELEASING: 'En diffusion',
  CANCELLED: 'Annulé', HIATUS: 'En pause', MOVIE: 'Film', SPECIAL: 'Spécial', MUSIC: 'Clip', ONE_SHOT: 'One shot',
  WINTER: 'Hiver', SPRING: 'Printemps', SUMMER: 'Été', FALL: 'Automne',
};

/** The formats a list or a search of this type can hold, in display order. */
export const formatsByType: Record<MediaType, MediaFormat[]> = {
  ANIME: ['TV', 'TV_SHORT', 'MOVIE', 'SPECIAL', 'OVA', 'ONA', 'MUSIC'],
  MANGA: ['MANGA', 'NOVEL', 'ONE_SHOT'],
};

/** Where a release can stand, in display order. */
export const mediaStatuses: MediaStatus[] = ['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'HIATUS', 'CANCELLED'];

/** Turns AniList enum values into labels: "LIGHT_NOVEL" → "Light Novel". */
export function formatEnum(value: string | null | undefined): string {
  if (!value) return '';
  return enumLabels[value] ?? value
    .split('_')
    .map((word) => (enumAcronyms.has(word) ? word : word.charAt(0) + word.slice(1).toLowerCase()))
    .join(' ');
}

/** What kind of work a media is: "Anime", "Film", "Manga", "Light novel"… */
export function formatContentKind(media: Pick<MediaSummary, 'type' | 'format'>): string {
  const isSeries = media.format === 'TV' || media.format === 'TV_SHORT';
  if (media.type === 'ANIME' && (isSeries || !media.format)) return 'Anime';
  return formatEnum(media.format ?? media.type);
}

const statusLabels: Record<MediaType, Record<MediaListStatus, string>> = {
  ANIME: { CURRENT: 'En cours', PLANNING: 'À voir', COMPLETED: 'Résolu', PAUSED: 'En pause', DROPPED: 'Abandonné', REPEATING: 'Je revois' },
  MANGA: { CURRENT: 'En cours', PLANNING: 'À lire', COMPLETED: 'Résolu', PAUSED: 'En pause', DROPPED: 'Abandonné', REPEATING: 'Je relis' },
};

export const formatListStatus = (status: MediaListStatus, type: MediaType = 'ANIME') => statusLabels[type][status];

/** CSS variable holding a list status colour, e.g. CURRENT → var(--statusCurrent). */
export const statusColor = (status: MediaListStatus) => `var(--status${status.charAt(0)}${status.slice(1).toLowerCase()})`;

const seasonLabels: Record<MediaSeason, string> = { WINTER: 'Hiver', SPRING: 'Printemps', SUMMER: 'Été', FALL: 'Automne' };
export const formatSeason = (season: MediaSeason) => seasonLabels[season];

export const unitLabel = (type: MediaType) => (type === 'MANGA' ? 'Chapitre' : 'Épisode');

/** Episodes out so far on a series still airing; null once finished, before episode 1 or without a schedule. */
export function airedEpisodeCount(media: Pick<MediaSummary, 'nextAiringEpisode'>): number | null {
  const airedCount = (media.nextAiringEpisode?.episode ?? 1) - 1;
  return airedCount > 0 ? airedCount : null;
}

/** "3 / 12", or "3 / 12 [5]" while the series airs: seen / announced [out so far]. */
export function formatProgress(progress: number, total: number | null, media: Pick<MediaSummary, 'nextAiringEpisode'>): string {
  const airedCount = airedEpisodeCount(media);
  if (airedCount !== null) return `${progress} / ${total ?? '?'} [${airedCount}]`;
  return total ? `${progress} / ${total}` : String(progress);
}

export const pluralize = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

const compactFormatter = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
export const formatCompact = (value: number) => compactFormatter.format(value);

const sizeUnits = ['o', 'Ko', 'Mo', 'Go', 'To'];

/** "1,4 Go", counted like Windows (1 Go = 1024 Mo). */
export function formatFileSize(bytes: number): string {
  const power = bytes > 0 ? Math.min(Math.floor(Math.log2(bytes) / 10), sizeUnits.length - 1) : 0;
  const amount = bytes / 1024 ** power;
  return `${amount.toLocaleString('fr-FR', { maximumFractionDigits: amount < 100 ? 1 : 0 })} ${sizeUnits[power]}`;
}

/** Time left until `airingAt` (Unix seconds), read from the clock at each call. */
export function formatCountdown(airingAt: number): string {
  const seconds = Math.max(0, airingAt - Math.floor(Date.now() / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}j ${hours}h`;
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/** `seconds` as m:ss, or h:mm:ss past an hour. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

export function formatFuzzyDate(date: FuzzyDate | null | undefined): string | null {
  if (!date?.year) return null;
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', timeZone: 'UTC' };
  if (date.month) options.month = 'short';
  if (date.month && date.day) options.day = 'numeric';
  return new Date(Date.UTC(date.year, (date.month ?? 1) - 1, date.day ?? 1)).toLocaleDateString('fr-FR', options);
}

export function formatRelativeTime(unixSeconds: number): string {
  const elapsed = Date.now() / 1000 - unixSeconds;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const formatter = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  for (const [unit, size] of units) {
    if (elapsed >= size) return formatter.format(-Math.floor(elapsed / size), unit);
  }
  return "à l'instant";
}

export interface ScoreScale {
  max: number;
  step: number;
}

export const scoreScales: Record<ScoreFormat, ScoreScale> = {
  POINT_100: { max: 100, step: 1 },
  POINT_10_DECIMAL: { max: 10, step: 0.5 },
  POINT_10: { max: 10, step: 1 },
  POINT_5: { max: 5, step: 1 },
  POINT_3: { max: 3, step: 1 },
};

const smileys = ['', '☹', '😐', '☺'];

export function formatUserScore(score: number, format: ScoreFormat): string {
  if (!score) return '–';
  if (format === 'POINT_3') return smileys[score] ?? String(score);
  if (format === 'POINT_5') return '★'.repeat(score);
  return format === 'POINT_10_DECIMAL' ? score.toFixed(1) : String(score);
}

/** A score with its scale when it has one: "8/10", "85/100", "★★★★". */
export function formatScoreOutOf(score: number, format: ScoreFormat): string {
  const label = formatUserScore(score, format);
  if (!score || format === 'POINT_3' || format === 'POINT_5') return label;
  return `${label}/${scoreScales[format].max}`;
}

export const todayAsFuzzyDate = (): FuzzyDate => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
};
