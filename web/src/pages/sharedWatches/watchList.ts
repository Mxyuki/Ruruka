import type { ListEntry } from '../../api/types';
import { partnerKey, type Partner } from '../../lib/groupWatchNote';
import { periodOf, toDate } from './recap';

export type StatusFilter = 'all' | 'ongoing' | 'finished' | 'other';
export type WatchSort = 'status' | 'recent' | 'start' | 'days' | 'title';

export interface PersonChoice {
  key: string;
  partner: Partner;
  avatarUrl: string | null;
  count: number;
}

export interface WatchRow {
  entry: ListEntry;
  partners: Partner[];
}

function statusGroupOf(entry: ListEntry): Exclude<StatusFilter, 'all'> {
  if (entry.status === 'COMPLETED') return 'finished';
  if (entry.status === 'CURRENT' || entry.status === 'REPEATING' || entry.status === 'PAUSED') return 'ongoing';
  return 'other';
}

export function countByStatus(rows: WatchRow[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { all: rows.length, ongoing: 0, finished: 0, other: 0 };
  for (const row of rows) counts[statusGroupOf(row.entry)]++;
  return counts;
}

/** Everyone noted on at least one group watch, the most frequent first. */
export function peopleOf(rows: WatchRow[], avatarOf: (partner: Partner) => string | null): PersonChoice[] {
  const people = new Map<string, PersonChoice>();
  for (const row of rows) {
    for (const partner of row.partners) {
      const key = partnerKey(partner);
      const known = people.get(key);
      if (known) known.count++;
      else people.set(key, { key, partner, avatarUrl: avatarOf(partner), count: 1 });
    }
  }
  return [...people.values()].sort((a, b) => b.count - a.count || a.partner.name.localeCompare(b.partner.name, 'fr'));
}

interface RowFilters {
  status: StatusFilter;
  /** Every one of these people must be on the group watch. */
  personKeys: string[];
  search: string;
}

export function filterRows(rows: WatchRow[], { status, personKeys, search }: RowFilters): WatchRow[] {
  const words = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (status !== 'all' && statusGroupOf(row.entry) !== status) return false;
    const keys = row.partners.map(partnerKey);
    if (!personKeys.every((key) => keys.includes(key))) return false;
    if (!words) return true;
    const { romaji, english, userPreferred } = row.entry.media.title;
    return [romaji, english, userPreferred].some((title) => title?.toLowerCase().includes(words));
  });
}

const startTime = (entry: ListEntry) => toDate(entry.startedAt)?.getTime() ?? 0;

// <-- En cours d'abord, puis en pause, à voir, terminés et abandonnés -->
const statusRank: Record<ListEntry['status'], number> = { CURRENT: 0, REPEATING: 0, PAUSED: 1, PLANNING: 2, COMPLETED: 3, DROPPED: 4 };

export function sortRows(rows: WatchRow[], sort: WatchSort, lastWatched: Map<number, number>): WatchRow[] {
  const recency = (entry: ListEntry) => lastWatched.get(entry.mediaId) ?? entry.updatedAt;
  const compare: Record<WatchSort, (a: ListEntry, b: ListEntry) => number> = {
    status: (a, b) => statusRank[a.status] - statusRank[b.status] || recency(b) - recency(a),
    recent: (a, b) => recency(b) - recency(a),
    start: (a, b) => startTime(b) - startTime(a),
    days: (a, b) => (periodOf(b).days ?? 0) - (periodOf(a).days ?? 0),
    title: (a, b) => a.media.title.userPreferred.localeCompare(b.media.title.userPreferred, 'fr'),
  };
  return [...rows].sort((a, b) => compare[sort](a.entry, b.entry));
}
