import { cached, invalidate, minuteMs } from '../cache';
import { groupPartnersByCost } from '../../lib/partnerGroups';
import { gql, gqlBackground, gqlBatch } from '../client';
import type { ComparisonEntry, FuzzyDate, ListEntry, ListEntryChanges, MediaListStatus, MediaType, PublicListEntry, ScoreFormat } from '../types';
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
          media { ${mediaSummaryFields} popularity tags { name rank isMediaSpoiler } }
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

export async function saveListEntry(mediaId: number, changes: ListEntryChanges): Promise<ListEntry> {
  const { SaveMediaListEntry } = await gql<{ SaveMediaListEntry: ListEntry }>(saveEntryMutation, { mediaId, ...changes });
  return SaveMediaListEntry;
}

/** One entry of a bulk update; the fields left out keep their value on AniList. */
export type EntrySave = { mediaId: number } & Pick<ListEntryChanges, 'notes' | 'customLists' | 'hiddenFromStatusLists' | 'status' | 'progress'>;

/** How many entries one bulk save request carries. */
export const entriesPerRequest = 10;

// <-- Plusieurs SaveMediaListEntry alias dans un seul envoi : AniList compte quand même une requête par dossier, mais l'aller-retour est unique -->
function bulkSaveMutation(count: number): string {
  const indexes = [...Array(count).keys()];
  const variables = indexes.map(
    (index) => `$m${index}: Int, $n${index}: String, $c${index}: [String], $h${index}: Boolean, $s${index}: MediaListStatus, $p${index}: Int`,
  );
  const fields = indexes.map(
    (index) => `e${index}: SaveMediaListEntry(
      mediaId: $m${index}, notes: $n${index}, customLists: $c${index}, hiddenFromStatusLists: $h${index}, status: $s${index}, progress: $p${index}
    ) { ${listEntryFields} }`,
  );
  return `mutation (${variables.join(', ')}) { ${fields.join(' ')} }`;
}

/**
 * Saves up to `entriesPerRequest` entries in one queued background request. Each result is the saved entry,
 * or the error AniList gave for that one.
 */
export async function saveEntries(saves: EntrySave[]): Promise<(ListEntry | Error)[]> {
  // <-- Une variable absente n'est pas envoyée à AniList, qui garde alors la valeur du dossier -->
  const variables: Record<string, unknown> = {};
  saves.forEach((save, index) => {
    variables[`m${index}`] = save.mediaId;
    variables[`n${index}`] = save.notes;
    variables[`c${index}`] = save.customLists;
    variables[`h${index}`] = save.hiddenFromStatusLists;
    variables[`s${index}`] = save.status;
    variables[`p${index}`] = save.progress;
  });
  const { data, firstError } = await gqlBatch<Record<string, ListEntry | null>>(bulkSaveMutation(saves.length), variables);
  return saves.map((_, index) => data[`e${index}`] ?? new Error(firstError ?? 'AniList a refusé cette modification.'));
}

/** How many entries one visibility request carries; AniList counts it as a single request. */
export const visibilitiesPerRequest = 50;

const visibilityMutation = `
  mutation ($ids: [Int], $isHidden: Boolean) {
    UpdateMediaListEntries(ids: $ids, hiddenFromStatusLists: $isHidden) { mediaId hiddenFromStatusLists updatedAt }
  }
`;

export type EntryVisibility = Pick<ListEntry, 'mediaId' | 'hiddenFromStatusLists' | 'updatedAt'>;

/** Hides up to `visibilitiesPerRequest` entries (by entry id) from AniList's status lists, or shows them again. */
export async function saveVisibility(entryIds: number[], isHidden: boolean): Promise<EntryVisibility[]> {
  const { UpdateMediaListEntries } = await gqlBackground<{ UpdateMediaListEntries: EntryVisibility[] }>(visibilityMutation, { ids: entryIds, isHidden });
  return UpdateMediaListEntries;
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
  /** Id and avatar are unknown when AniList shows none of their entries for these anime. */
  user: { id: number | null; name: string; avatar: { medium: string } | null };
  entries: PartnerEntry[];
}

/** Someone whose entries are wanted, with the anime they share with the viewer and their AniList id when known. */
export interface PartnerRequest {
  name: string;
  mediaIds: number[];
  userId: number | null;
}

const partnerEntryFields = `
  mediaId
  status
  progress
  score(format: $scoreFormat)
  startedAt { year month day }
  completedAt { year month day }
  updatedAt
  user { id name avatar { medium } }
`;

type PartnerRow = PartnerEntry & { user: { id: number; name: string; avatar: { medium: string } } };

// <-- AniList rend au plus 50 entrées par page ; le profil vient avec chaque entrée, un champ User à part coûterait une requête de plus -->
const entriesPerPage = 50;
const maxGroupPages = 40;

const byIdsQuery = `
  query ($userIds: [Int], $mediaIds: [Int], $page: Int, $scoreFormat: ScoreFormat) {
    Page(page: $page, perPage: ${entriesPerPage}) {
      pageInfo { hasNextPage }
      mediaList(userId_in: $userIds, mediaId_in: $mediaIds, type: ANIME) { ${partnerEntryFields} }
    }
  }
`;

const byNameQuery = `
  query ($userName: String, $mediaIds: [Int], $scoreFormat: ScoreFormat) {
    Page(perPage: ${entriesPerPage}) { mediaList(userName: $userName, type: ANIME, mediaId_in: $mediaIds) { ${partnerEntryFields} } }
  }
`;

interface Collected {
  user: PartnerList['user'] | null;
  entries: PartnerEntry[];
  isFound: boolean;
}

function collect(collected: Collected, row: PartnerRow): void {
  const { user, ...entry } = row;
  collected.user = user;
  collected.entries.push(entry);
}

// <-- Plusieurs personnes d'un coup (userId_in), regroupées seulement quand le pire cas ne coûte pas plus de pages -->
async function collectByIds(requests: PartnerRequest[], collected: Collected[], indexes: number[], mediaIds: number[], scoreFormat: ScoreFormat): Promise<void> {
  const indexById = new Map(indexes.map((index) => [requests[index]!.userId!, index]));
  for (let page = 1; page <= maxGroupPages; page++) {
    const { Page } = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; mediaList: PartnerRow[] } }>(byIdsQuery, {
      userIds: [...indexById.keys()],
      mediaIds,
      page,
      scoreFormat,
    });
    for (const row of Page.mediaList) {
      const index = indexById.get(row.user.id);
      // <-- Le groupe ramène aussi les anime qu'une personne a vus sans le lecteur : on ne garde que les siens -->
      if (index === undefined || !requests[index]!.mediaIds.includes(row.mediaId)) continue;
      collect(collected[index]!, row);
    }
    if (!Page.pageInfo.hasNextPage) return;
  }
}

async function collectByName(request: PartnerRequest, collected: Collected, scoreFormat: ScoreFormat): Promise<void> {
  const ids = [...request.mediaIds].sort((a, b) => a - b);
  for (let start = 0; start === 0 || start < ids.length; start += entriesPerPage) {
    const { data } = await gqlBatch<{ Page: { mediaList: PartnerRow[] } | null }>(
      byNameQuery,
      { userName: request.name, mediaIds: ids.slice(start, start + entriesPerPage), scoreFormat },
      'now',
    );
    // <-- AniList répond une erreur à la place de la page quand personne ne porte ce nom -->
    if (!data.Page) {
      collected.isFound = false;
      return;
    }
    for (const row of data.Page.mediaList) collect(collected, row);
  }
}

/**
 * People's entries among the anime they share with the viewer. Those with a known id are asked by groups
 * (see `groupPartnersByCost`), the others by name, one request per 50 anime. A name no AniList member has
 * comes back as null; private entries are left out by AniList.
 */
export async function fetchPartnerLists(requests: PartnerRequest[], scoreFormat: ScoreFormat): Promise<(PartnerList | null)[]> {
  const collected: Collected[] = requests.map(() => ({ user: null, entries: [], isFound: true }));
  const withId = requests.map((request, index) => ({ request, index })).filter(({ request }) => request.userId !== null);
  const groups = groupPartnersByCost(withId.map(({ request }) => request.mediaIds));
  await Promise.all([
    ...groups.map((group) => {
      const indexes = group.indexes.map((position) => withId[position]!.index);
      return collectByIds(requests, collected, indexes, group.mediaIds, scoreFormat);
    }),
    ...requests.map((request, index) => (request.userId === null ? collectByName(request, collected[index]!, scoreFormat) : Promise.resolve())),
  ]);
  return requests.map((request, index) => {
    const { user, entries, isFound } = collected[index]!;
    if (!isFound) return null;
    return { user: user ?? { id: request.userId, name: request.name, avatar: null }, entries };
  });
}

/** An entry of someone else's anime list that carries a note. */
export interface NotedEntry {
  mediaId: number;
  status: MediaListStatus;
  progress: number;
  notes: string;
}

export interface NotedList {
  user: { id: number; name: string; avatar: { medium: string } };
  entries: NotedEntry[];
}

// <-- Ni titre ni image : une grande liste reste légère, les titres manquants sont demandés à part -->
const notedListQuery = `
  query ($userName: String) {
    MediaListCollection(userName: $userName, type: ANIME, forceSingleCompletedList: true) {
      user { id name avatar { medium } }
      lists { entries { id mediaId status progress notes } }
    }
  }
`;

/** A user's anime entries that have a note, in one light request (private entries are left out by AniList). */
export async function fetchNotedList(userName: string): Promise<NotedList> {
  const { MediaListCollection } = await gql<{
    MediaListCollection: { user: NotedList['user']; lists: { entries: (Omit<NotedEntry, 'notes'> & { id: number; notes: string | null })[] }[] };
  }>(notedListQuery, { userName });
  const entries = uniqueEntries(MediaListCollection.lists)
    .filter((entry): entry is typeof entry & { notes: string } => Boolean(entry.notes?.trim()))
    .map(({ mediaId, status, progress, notes }) => ({ mediaId, status, progress, notes }));
  return { user: MediaListCollection.user, entries };
}

/** Someone's list reduced to the status of each media, for Explorer's friends filter. */
export interface ListStatuses {
  user: { id: number; name: string; avatar: { medium: string } };
  statuses: Map<number, MediaListStatus>;
}

// <-- Seulement l'identifiant et le statut : une liste de mille anime tient dans une requête légère -->
const listStatusesQuery = `
  query ($userName: String, $type: MediaType) {
    MediaListCollection(userName: $userName, type: $type, forceSingleCompletedList: true) {
      user { id name avatar { medium } }
      lists { entries { id mediaId status } }
    }
  }
`;

/** A user's entries of one type, as media id → status, in one request kept 10 minutes (AniList leaves private entries out). */
export function fetchListStatuses(userName: string, type: MediaType): Promise<ListStatuses> {
  return cached(`listStatuses:${type}:${userName.toLowerCase()}`, 10 * minuteMs, async () => {
    const { MediaListCollection } = await gql<{
      MediaListCollection: { user: ListStatuses['user']; lists: { entries: { id: number; mediaId: number; status: MediaListStatus }[] }[] };
    }>(listStatusesQuery, { userName, type });
    const statuses = new Map(uniqueEntries(MediaListCollection.lists).map((entry) => [entry.mediaId, entry.status]));
    return { user: MediaListCollection.user, statuses };
  });
}
