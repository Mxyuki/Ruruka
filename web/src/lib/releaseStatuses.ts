import type { ListEntry, MediaStatus, MediaType } from '../api/types';

/** The releases of a list not over yet, as media id → where each one stood at the last look. */
export type ReleaseStatuses = Record<number, MediaStatus>;

interface SavedReleaseStatuses {
  viewerId: number;
  statuses: ReleaseStatuses;
}

// <-- Le numéro change avec la forme des données : une ancienne sauvegarde est alors ignorée -->
const storageKeyFor = (type: MediaType) => `ruruka.releaseStatuses.1.${type}`;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The statuses kept for this account; empty when there are none or they can't be read. */
export function readReleaseStatuses(viewerId: number, type: MediaType): ReleaseStatuses {
  const text = localStorage.getItem(storageKeyFor(type));
  if (!text) return {};
  try {
    const saved: unknown = JSON.parse(text);
    return isRecord(saved) && saved.viewerId === viewerId && isRecord(saved.statuses) ? (saved.statuses as ReleaseStatuses) : {};
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}

/** Replaces the kept statuses; throws when the storage is full or refused. */
export function writeReleaseStatuses(viewerId: number, type: MediaType, statuses: ReleaseStatuses): void {
  const saved: SavedReleaseStatuses = { viewerId, statuses };
  localStorage.setItem(storageKeyFor(type), JSON.stringify(saved));
}

/** Whether a release started, ended or paused since the last look; false for one never seen before it was over. */
export function hasReleaseChanged(entry: ListEntry, known: ReleaseStatuses): boolean {
  const before = known[entry.mediaId];
  return before !== undefined && before !== entry.media.status;
}

/** What to keep for the next look. An entry still to file keeps its old status, so that it is tried again. */
export function releaseStatusesOf(entries: ListEntry[], known: ReleaseStatuses, unfiledIds: Set<number>): ReleaseStatuses {
  const statuses: ReleaseStatuses = {};
  for (const { mediaId, media } of entries) {
    const status = unfiledIds.has(mediaId) ? known[mediaId] : media.status;
    if (status && status !== 'FINISHED' && status !== 'CANCELLED') statuses[mediaId] = status;
  }
  return statuses;
}
