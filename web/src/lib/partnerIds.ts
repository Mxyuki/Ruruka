/** AniList ids of the people noted on group watches, by lower-case name, so their lists can be asked by id in groups. */
export type PartnerIds = Record<string, number>;

interface SavedPartnerIds {
  viewerId: number;
  ids: PartnerIds;
}

// <-- Le numéro change avec la forme des données : une ancienne sauvegarde est alors ignorée -->
const storageKey = 'ruruka.partnerIds.1';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The ids kept for this account; empty when there are none or they can't be read. */
export function readPartnerIds(viewerId: number): PartnerIds {
  const text = localStorage.getItem(storageKey);
  if (!text) return {};
  try {
    const saved: unknown = JSON.parse(text);
    if (!isRecord(saved) || saved.viewerId !== viewerId || !isRecord(saved.ids)) return {};
    return Object.fromEntries(Object.entries(saved.ids).filter((pair): pair is [string, number] => typeof pair[1] === 'number'));
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}

/** Replaces the kept ids; throws when the storage is full or refused. */
export function writePartnerIds(viewerId: number, ids: PartnerIds): void {
  const saved: SavedPartnerIds = { viewerId, ids };
  localStorage.setItem(storageKey, JSON.stringify(saved));
}
