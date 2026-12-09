/** Who was in a session when an episode of an anime was finished, waiting for the viewer to keep it or not. */
export interface SessionPartners {
  mediaId: number;
  title: string;
  coverUrl: string;
  /** AniList names of the others in the session. */
  names: string[];
  /** Unix milliseconds of the last episode finished together. */
  seenAt: number;
}

interface SavedSessionPartners {
  viewerId: number;
  suggestions: SessionPartners[];
}

// <-- Le numéro change avec la forme des données : une ancienne sauvegarde est alors ignorée -->
const storageKey = 'ruruka.sessionPartners.1';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function isSuggestion(value: unknown): value is SessionPartners {
  if (!isRecord(value)) return false;
  const { mediaId, title, coverUrl, names, seenAt } = value;
  return typeof mediaId === 'number' && typeof title === 'string' && typeof coverUrl === 'string' && typeof seenAt === 'number'
    && Array.isArray(names) && names.every((name) => typeof name === 'string');
}

/** The suggestions kept for this account; empty when there are none or they can't be read. */
export function readSessionPartners(viewerId: number): SessionPartners[] {
  const text = localStorage.getItem(storageKey);
  if (!text) return [];
  try {
    const saved: unknown = JSON.parse(text);
    if (!isRecord(saved) || saved.viewerId !== viewerId || !Array.isArray(saved.suggestions)) return [];
    return saved.suggestions.filter(isSuggestion);
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

/** Replaces the kept suggestions; throws when the storage is full or refused. */
export function writeSessionPartners(viewerId: number, suggestions: SessionPartners[]): void {
  const saved: SavedSessionPartners = { viewerId, suggestions };
  localStorage.setItem(storageKey, JSON.stringify(saved));
}
