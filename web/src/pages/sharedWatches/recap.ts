import type { PartnerEntry } from '../../api/queries/list';
import type { FuzzyDate, ListEntry } from '../../api/types';
import { partnerKey, type Partner } from '../../lib/groupWatchNote';
import type { PartnerListState } from '../../state/sharedWatches.svelte';

const dayMs = 86_400_000;

export function toDate(date: FuzzyDate | null | undefined): Date | null {
  if (!date?.year || !date.month || !date.day) return null;
  return new Date(date.year, date.month - 1, date.day);
}

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

/** Calendar days from `start` to `end`, both counted: a group watch started and finished the same day took 1 day. */
const daysSpanned = (start: Date, end: Date) => Math.max(1, Math.round((end.getTime() - start.getTime()) / dayMs) + 1);

/** Whole days from a Unix time in seconds to now. */
export const daysSince = (unixSeconds: number) => Math.max(0, Math.floor((Date.now() / 1000 - unixSeconds) / 86_400));

interface WatchPeriod {
  start: Date | null;
  end: Date | null;
  /** Days taken, or days since the start while it goes on; null without a start date. */
  days: number | null;
}

type DatedEntry = Pick<PartnerEntry, 'status' | 'startedAt' | 'completedAt'>;

export function periodOf(entry: DatedEntry): WatchPeriod {
  const start = toDate(entry.startedAt);
  const end = entry.status === 'COMPLETED' ? toDate(entry.completedAt) : null;
  return { start, end, days: start ? daysSpanned(start, end ?? startOfToday()) : null };
}

/** The episodes the viewer watched of an entry; a completed anime counts all of them. */
const watchedEpisodes = (entry: ListEntry) => (entry.status === 'COMPLETED' ? Math.max(entry.progress, entry.media.episodes ?? 0) : entry.progress);

export interface Watcher {
  key: string;
  name: string;
  avatarUrl: string | null;
  isViewer: boolean;
  partner: Partner | null;
  entry: DatedEntry & Pick<PartnerEntry, 'progress' | 'score'> | null;
  /** Why `entry` is missing for a partner. */
  absence: 'offAniList' | 'loading' | 'notListed' | 'failed' | null;
}

interface Viewer {
  name: string;
  avatarUrl: string;
}

/** The viewer then each partner, with their entry for this anime when AniList has it. */
export function watchersOf(entry: ListEntry, partners: Partner[], viewer: Viewer, listOf: (name: string) => PartnerListState | undefined): Watcher[] {
  const viewerWatcher: Watcher = { key: 'viewer', name: viewer.name, avatarUrl: viewer.avatarUrl, isViewer: true, partner: null, entry, absence: null };
  return [viewerWatcher, ...partners.map((partner) => partnerWatcher(entry.mediaId, partner, listOf))];
}

function partnerWatcher(mediaId: number, partner: Partner, listOf: (name: string) => PartnerListState | undefined): Watcher {
  const base = { key: partnerKey(partner), name: partner.name, isViewer: false, partner };
  if (!partner.isOnAniList) return { ...base, avatarUrl: null, entry: null, absence: 'offAniList' };
  const state = listOf(partner.name);
  if (!state || state.status === 'loading') return { ...base, avatarUrl: null, entry: null, absence: 'loading' };
  if (state.status === 'failed') return { ...base, avatarUrl: null, entry: null, absence: 'failed' };
  const found = state.list.entries.find((candidate) => candidate.mediaId === mediaId) ?? null;
  return { ...base, name: state.list.user.name, avatarUrl: state.list.user.avatar?.medium ?? null, entry: found, absence: found ? null : 'notListed' };
}

interface ScoreGap {
  entry: ListEntry;
  viewerScore: number;
  partnerScore: number;
}

interface Timed {
  entry: ListEntry;
  days: number;
}

export interface PersonStats {
  watchCount: number;
  finishedCount: number;
  ongoingCount: number;
  episodeCount: number;
  /** Minutes over the anime whose episode length AniList knows. */
  minutes: number;
  firstStart: Date | null;
  fastest: Timed | null;
  longest: Timed | null;
  /** Anime both scored, with the means and gaps; empty for someone off AniList. */
  scored: ScoreGap[];
  viewerMean: number | null;
  partnerMean: number | null;
  meanGap: number | null;
  sameScoreCount: number;
  biggestGap: ScoreGap | null;
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/** What the viewer shares with one partner over `entries`, the group watches that list them. */
export function statsWith(entries: ListEntry[], partnerEntries: PartnerEntry[], durations: Map<number, number | null>): PersonStats {
  const finished = entries.filter((entry) => entry.status === 'COMPLETED');
  const timed = finished.flatMap((entry): Timed[] => {
    const { days } = periodOf(entry);
    return days ? [{ entry, days }] : [];
  });
  const byDays = [...timed].sort((a, b) => a.days - b.days);
  const starts = entries.map((entry) => toDate(entry.startedAt)).filter((date): date is Date => date !== null);
  const scored = finished.flatMap((entry): ScoreGap[] => {
    const partnerScore = partnerEntries.find((candidate) => candidate.mediaId === entry.mediaId)?.score ?? 0;
    return entry.score && partnerScore ? [{ entry, viewerScore: entry.score, partnerScore }] : [];
  });
  const gaps = scored.map((gap) => Math.abs(gap.viewerScore - gap.partnerScore));
  const biggestGap = [...scored].sort((a, b) => Math.abs(b.viewerScore - b.partnerScore) - Math.abs(a.viewerScore - a.partnerScore))[0];

  return {
    watchCount: entries.length,
    finishedCount: finished.length,
    ongoingCount: entries.filter((entry) => entry.status === 'CURRENT' || entry.status === 'REPEATING').length,
    episodeCount: entries.reduce((sum, entry) => sum + watchedEpisodes(entry), 0),
    minutes: entries.reduce((sum, entry) => sum + watchedEpisodes(entry) * (durations.get(entry.mediaId) ?? 0), 0),
    firstStart: starts.length ? new Date(Math.min(...starts.map((date) => date.getTime()))) : null,
    fastest: byDays[0] ?? null,
    longest: byDays.length > 1 ? (byDays.at(-1) ?? null) : null,
    scored,
    viewerMean: mean(scored.map((gap) => gap.viewerScore)),
    partnerMean: mean(scored.map((gap) => gap.partnerScore)),
    meanGap: mean(gaps),
    sameScoreCount: gaps.filter((gap) => gap === 0).length,
    biggestGap: biggestGap && biggestGap.viewerScore !== biggestGap.partnerScore ? biggestGap : null,
  };
}

/** « 2 j 4 h », « 5 h 20 », « 45 min ». */
export function formatWatchTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)} j ${hours % 24} h`;
  if (hours > 0) return `${hours} h ${String(Math.round(minutes % 60)).padStart(2, '0')}`;
  return `${Math.round(minutes)} min`;
}

export const formatDays = (days: number) => `${days} jour${days > 1 ? 's' : ''}`;

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDate = (date: Date) => dateFormatter.format(date);
