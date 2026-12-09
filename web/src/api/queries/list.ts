import { cached, invalidate, minuteMs } from '../cache';
import { gql, gqlBackground } from '../client';
import type { ComparisonEntry, FuzzyDate, ListEntry, ListEntryChanges, MediaListStatus, MediaSummary, MediaType, PublicListEntry, ScoreFormat } from '../types';
import { listEntryFields, mediaSummaryFields } from './fragments';

const listCollectionQuery = `
  query ($userId: Int, $type: MediaType) {
    MediaListCollection(userId: $userId, type: $type, forceSingleCompletedList: true) {
      lists { entries { ${listEntryFields} } }
    }
  }
`;

export async function fetchListCollection(userId: number, type: MediaType): Promise<ListEntry[]> {
  const { MediaListCollection } = await gql<{ MediaListCollection: { lists: { entries: ListEntry[] }[] } }>(
    listCollectionQuery,
    { userId, type },
  );
  return uniqueEntries(MediaListCollection.lists);
}

// <-- Les listes perso répètent des entrées déjà présentes : on dédoublonne -->
function uniqueEntries<T extends { id: number }>(lists: { entries: T[] }[]): T[] {
  const byId = new Map<number, T>();
  for (const list of lists) {
    for (const entry of list.entries) byId.set(entry.id, entry);
  }
  return [...byId.values()];
}

// <-- La note est convertie par AniList dans le format du lecteur, pour s'afficher comme sa propre liste -->
const userListQuery = `
  query ($userName: String, $type: MediaType, $scoreFormat: ScoreFormat) {
    MediaListCollection(userName: $userName, type: $type, forceSingleCompletedList: true) {
      lists {
        entries {
          id
          mediaId
          status
          progress
          score(format: $scoreFormat)
          updatedAt
          customLists(asArray: true)
          media { ${mediaSummaryFields} }
        }
      }
    }
  }
`;

/** Another user's public list, with scores in `scoreFormat`. Private entries are left out by AniList. */
export function fetchUserList(userName: string, type: MediaType, scoreFormat: ScoreFormat): Promise<PublicListEntry[]> {
  return cached(`userList:${userName.toLowerCase()}:${type}:${scoreFormat}`, 5 * minuteMs, async () => {
    const { MediaListCollection } = await gql<{ MediaListCollection: { lists: { entries: PublicListEntry[] }[] } }>(
      userListQuery,
      { userName, type, scoreFormat },
    );
    return uniqueEntries(MediaListCollection.lists);
  });
}

const comparisonListQuery = `
  query ($userName: String, $type: MediaType, $scoreFormat: ScoreFormat) {
    MediaListCollection(userName: $userName, type: $type, forceSingleCompletedList: true) {
      lists {
        entries {
          id
          mediaId
          status
          score100: score(format: POINT_100)
          score(format: $scoreFormat)
          media { ${mediaSummaryFields} genres popularity tags { name rank isMediaSpoiler } }
        }
      }
    }
  }
`;

export interface ComparisonList {
  entries: ComparisonEntry[];
  /** Unix milliseconds, so the page can say how old a kept list is. */
  loadedAt: number;
}

const comparisonCacheKey = 'compareList:';

/**
 * A user's whole list with genres and tags, to compare two detectives' tastes. It stays in memory for
 * `cacheMinutes` (a big list weighs ~2 MB from AniList); 0 always asks AniList again.
 */
export function fetchComparisonList(userName: string, type: MediaType, scoreFormat: ScoreFormat, cacheMinutes: number): Promise<ComparisonList> {
  const load = async () => {
    const { MediaListCollection } = await gql<{ MediaListCollection: { lists: { entries: ComparisonEntry[] }[] } }>(
      comparisonListQuery,
      { userName, type, scoreFormat },
    );
    return { entries: uniqueEntries(MediaListCollection.lists), loadedAt: Date.now() };
  };
  if (cacheMinutes <= 0) return load();
  return cached(`${comparisonCacheKey}${userName.toLowerCase()}:${type}:${scoreFormat}`, cacheMinutes * minuteMs, load);
}

/** Drops every kept comparison list, so the next comparison asks AniList again. */
export const forgetComparisonLists = () => invalidate(comparisonCacheKey);

const saveEntryMutation = `
  mutation (
    $mediaId: Int, $status: MediaListStatus, $progress: Int, $progressVolumes: Int, $score: Float,
    $repeat: Int, $private: Boolean, $notes: String, $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput,
    $customLists: [String], $hiddenFromStatusLists: Boolean
  ) {
    SaveMediaListEntry(
      mediaId: $mediaId, status: $status, progress: $progress, progressVolumes: $progressVolumes, score: $score,
      repeat: $repeat, private: $private, notes: $notes, startedAt: $startedAt, completedAt: $completedAt,
      customLists: $customLists, hiddenFromStatusLists: $hiddenFromStatusLists
    ) { ${listEntryFields} }
  }
`;

/** Saves an entry; `priority: 'background'` waits its turn in the spaced-out queue, for bulk rewrites. */
export async function saveListEntry(mediaId: number, changes: ListEntryChanges, priority: 'now' | 'background' = 'now'): Promise<ListEntry> {
  const send = priority === 'background' ? gqlBackground : gql;
  const { SaveMediaListEntry } = await send<{ SaveMediaListEntry: ListEntry }>(saveEntryMutation, { mediaId, ...changes });
  return SaveMediaListEntry;
}

const deleteEntryMutation = `
  mutation ($id: Int) { DeleteMediaListEntry(id: $id) { deleted } }
`;

export async function deleteListEntry(id: number): Promise<void> {
  await gql(deleteEntryMutation, { id });
}

/** What Explorer's filters and sorts need about a media of the viewer's list, beyond its summary. */
export interface ListTraits {
  genres: string[];
  tags: { name: string; rank: number }[];
  popularity: number | null;
  favourites: number | null;
  trending: number | null;
  startDate: FuzzyDate;
}

const listTraitsQuery = `
  query ($userId: Int, $type: MediaType) {
    MediaListCollection(userId: $userId, type: $type, forceSingleCompletedList: true) {
      lists {
        entries {
          mediaId
          media { genres popularity favourites trending startDate { year month day } tags { name rank } }
        }
      }
    }
  }
`;

/**
 * Genres, tags and popularity of the viewer's whole list in one call, so Explorer can filter a
 * status of the list here instead of paging through AniList. `entryCount` keys the cache: a list
 * that grew is read again.
 */
export function fetchListTraits(userId: number, type: MediaType, entryCount: number): Promise<Map<number, ListTraits>> {
  return cached(`listTraits:${userId}:${type}:${entryCount}`, 10 * minuteMs, async () => {
    const { MediaListCollection } = await gql<{ MediaListCollection: { lists: { entries: { mediaId: number; media: ListTraits }[] }[] } }>(
      listTraitsQuery,
      { userId, type },
    );
    const traits = new Map<number, ListTraits>();
    for (const list of MediaListCollection.lists) {
      for (const entry of list.entries) traits.set(entry.mediaId, entry.media);
    }
    return traits;
  });
}

/** A group watch partner's entry for one of the viewer's group watches, score in the viewer's format. */
export type PartnerEntry = Pick<ListEntry, 'mediaId' | 'status' | 'progress' | 'score' | 'startedAt' | 'completedAt' | 'updatedAt'>;

export interface PartnerList {
  user: { id: number; name: string; avatar: { medium: string } };
  entries: PartnerEntry[];
}

const partnerListQuery = `
  query ($userName: String, $ids: [Int], $scoreFormat: ScoreFormat) {
    User(name: $userName) { id name avatar { medium } }
    Page(perPage: 50) {
      mediaList(userName: $userName, type: ANIME, mediaId_in: $ids) {
        mediaId
        status
        progress
        score(format: $scoreFormat)
        startedAt { year month day }
        completedAt { year month day }
        updatedAt
      }
    }
  }
`;

// <-- AniList rend au plus 50 entrées par page : les identifiants partent par paquets de 50 -->
const partnerIdsPerRequest = 50;

/** A user's entries among `mediaIds` (private ones are left out by AniList). Fails when no AniList user has this name. */
export function fetchPartnerList(userName: string, mediaIds: number[], scoreFormat: ScoreFormat): Promise<PartnerList> {
  const ids = [...mediaIds].sort((a, b) => a - b);
  return cached(`partnerList:${userName.toLowerCase()}:${scoreFormat}:${ids.join(',')}`, 5 * minuteMs, async () => {
    let user: PartnerList['user'] | null = null;
    const entries: PartnerEntry[] = [];
    for (let start = 0; start === 0 || start < ids.length; start += partnerIdsPerRequest) {
      const result = await gql<{ User: PartnerList['user']; Page: { mediaList: PartnerEntry[] } }>(partnerListQuery, {
        userName,
        ids: ids.slice(start, start + partnerIdsPerRequest),
        scoreFormat,
      });
      user = result.User;
      entries.push(...result.Page.mediaList);
    }
    if (!user) throw new Error(`Aucun membre AniList ne s’appelle ${userName}.`);
    return { user, entries };
  });
}

/** An entry of someone else's anime list that carries a note. */
export interface NotedEntry {
  mediaId: number;
  status: MediaListStatus;
  progress: number;
  notes: string;
  media: MediaSummary;
}

export interface NotedList {
  user: { name: string; avatar: { medium: string } };
  entries: NotedEntry[];
}

const notedListQuery = `
  query ($userName: String) {
    MediaListCollection(userName: $userName, type: ANIME, forceSingleCompletedList: true) {
      user { name avatar { medium } }
      lists { entries { id mediaId status progress notes media { ${mediaSummaryFields} } } }
    }
  }
`;

/** A user's anime entries that have a note, in one request (private entries are left out by AniList). */
export async function fetchNotedList(userName: string): Promise<NotedList> {
  const { MediaListCollection } = await gql<{
    MediaListCollection: { user: NotedList['user']; lists: { entries: (Omit<NotedEntry, 'notes'> & { id: number; notes: string | null })[] }[] };
  }>(notedListQuery, { userName });
  const entries = uniqueEntries(MediaListCollection.lists)
    .filter((entry): entry is typeof entry & { notes: string } => Boolean(entry.notes?.trim()))
    .map(({ mediaId, status, progress, notes, media }) => ({ mediaId, status, progress, notes, media }));
  return { user: MediaListCollection.user, entries };
}
