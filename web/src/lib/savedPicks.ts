import type { MediaSummary } from '../api/types';

export interface ForYouPick {
  media: MediaSummary;
  reasons: string[];
}

export interface SavedPicks {
  viewerId: number;
  /** Unix milliseconds. */
  drawnAt: number;
  picks: ForYouPick[];
}

// <-- Le numéro change avec la forme des données : une ancienne sauvegarde est alors ignorée, puis refaite -->
const storageKey = 'ruruka.forYou.1';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const isPick = (value: unknown) => isRecord(value) && isRecord(value.media) && typeof value.media.id === 'number' && Array.isArray(value.reasons);

function isSavedPicks(value: unknown): value is SavedPicks {
  if (!isRecord(value) || typeof value.viewerId !== 'number' || typeof value.drawnAt !== 'number') return false;
  return Array.isArray(value.picks) && value.picks.every(isPick);
}

/** The recommendations kept from an earlier launch for this account; null when there are none or they can't be read. */
export function readSavedPicks(viewerId: number): SavedPicks | null {
  const text = localStorage.getItem(storageKey);
  if (!text) return null;
  try {
    const saved: unknown = JSON.parse(text);
    return isSavedPicks(saved) && saved.viewerId === viewerId ? saved : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** Replaces the kept recommendations; throws when the storage is full or refused. */
export function writeSavedPicks(saved: SavedPicks): void {
  localStorage.setItem(storageKey, JSON.stringify(saved));
}

/** Monday 00:00, local time, of the week holding `time` (Unix milliseconds). */
function weekStart(time: number): number {
  const day = new Date(time);
  const daysSinceMonday = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysSinceMonday).getTime();
}

export const isSameWeek = (first: number, second: number) => weekStart(first) === weekStart(second);
