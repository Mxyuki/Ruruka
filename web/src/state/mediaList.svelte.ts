import { SvelteMap } from 'svelte/reactivity';
import { backgroundTurn } from '../api/client';
import {
  deleteListEntry,
  entriesPerRequest,
  fetchListCollection,
  saveEntries,
  saveListEntry,
  saveVisibility,
  visibilitiesPerRequest,
  type EntrySave,
} from '../api/queries/list';
import type { ListEntry, ListEntryChanges, MediaSummary, MediaType } from '../api/types';
import { todayAsFuzzyDate } from '../lib/format';
import { listRules } from './listRules.svelte';
import { session } from './session.svelte';

type EntryState = Pick<ListEntry, 'status' | 'startedAt' | 'completedAt' | 'repeat'>;

/**
 * Mirrors AniList's own list editor: progress starts an entry, the last episode completes it,
 * and finishing a rewatch counts one more repeat.
 */
export function statusChangesFor(entry: EntryState | undefined, progress: number, total: number | null): ListEntryChanges {
  const today = todayAsFuzzyDate();
  const startDate = entry?.startedAt?.year ? {} : { startedAt: today };
  const isFinished = Boolean(total && progress >= total);

  if (isFinished && entry?.status === 'REPEATING') {
    return { status: 'COMPLETED', repeat: entry.repeat + 1 };
  }
  if (isFinished && entry?.status !== 'COMPLETED') {
    return { status: 'COMPLETED', ...startDate, ...(!entry?.completedAt?.year && { completedAt: today }) };
  }
  if (progress > 0 && (!entry || ['PLANNING', 'PAUSED', 'DROPPED'].includes(entry.status))) {
    return { status: 'CURRENT', ...startDate };
  }
  return entry ? {} : { status: 'PLANNING' };
}

/**
 * Finishing episode 1 of a completed anime starts a rewatch; any other episode of it changes nothing,
 * so watching one scene again never rewinds the list. A one-episode anime is over as soon as it starts.
 */
function rewatchStartChanges(entry: EntryState | undefined, episode: number, total: number | null): ListEntryChanges | null {
  if (entry?.status !== 'COMPLETED' || episode !== 1) return null;
  if (total === 1) return { repeat: entry.repeat + 1 };
  return { status: 'REPEATING', progress: 1 };
}

export const totalUnits = (media: MediaSummary) => (media.type === 'MANGA' ? media.chapters : media.episodes);

export type WatchResult = 'updated' | 'alreadyWatched' | 'rewatchStarted';

/** How far a bulk update is; `remainingRequests` is what AniList will still count, for the time left. */
export interface BulkProgress {
  done: number;
  total: number;
  remainingRequests: number;
}

const maxListAgeMs = 24 * 60 * 60 * 1000;

class MediaListStore {
  private entries = new SvelteMap<number, ListEntry>();
  private loadTimes = $state<Record<MediaType, number | null>>({ ANIME: null, MANGA: null });
  private pendingLoads = new Map<MediaType, Promise<void>>();

  isLoaded(type: MediaType): boolean {
    return this.loadTimes[type] !== null;
  }

  /** When the list was last read from AniList, in ms; null before the first time. */
  loadedAt(type: MediaType): number | null {
    return this.loadTimes[type];
  }

  /** Loads the viewer's list once; later calls reuse it unless `force` is set. */
  load(type: MediaType, force = false): Promise<void> {
    if (this.isLoaded(type) && !force) return Promise.resolve();
    const existing = this.pendingLoads.get(type);
    if (existing) return existing;

    const viewerId = session.viewer?.id;
    if (!viewerId) return Promise.reject(new Error('Tu n’es pas connecté·e.'));

    const request = fetchListCollection(viewerId, type)
      .then((entries) => {
        for (const [mediaId, entry] of this.entries) {
          if (entry.media.type === type) this.entries.delete(mediaId);
        }
        for (const entry of entries) this.entries.set(entry.mediaId, entry);
        this.loadTimes[type] = Date.now();
      })
      .finally(() => this.pendingLoads.delete(type));
    this.pendingLoads.set(type, request);
    return request;
  }

  // <-- AniList peut noter la fin d'une diffusion bien après le dernier épisode, sans rien annoncer : d'où la relecture quotidienne -->
  /** Reloads the list when an episode it announces has aired since it was loaded, or once it is a day old. */
  refreshIfOutdated(type: MediaType): Promise<void> {
    const loadedAt = this.loadedAt(type);
    if (loadedAt === null) return Promise.resolve();
    const isOld = Date.now() - loadedAt > maxListAgeMs;
    const hasAired = this.list(type).some((entry) => (entry.media.nextAiringEpisode?.airingAt ?? Infinity) <= Date.now() / 1000);
    return isOld || hasAired ? this.load(type, true) : Promise.resolve();
  }

  entryFor(mediaId: number): ListEntry | undefined {
    return this.entries.get(mediaId);
  }

  list(type: MediaType): ListEntry[] {
    return [...this.entries.values()].filter((entry) => entry.media.type === type);
  }

  /**
   * Saves changes, adding the status/date changes AniList itself would make for a progress update,
   * then the custom lists the viewer's rules want for the result.
   */
  async save(media: MediaSummary, changes: ListEntryChanges): Promise<ListEntry> {
    // <-- Sans la liste chargée, le dossier semblerait n'être dans aucune liste perso, et les siennes seraient écrasées -->
    await this.load(media.type);
    const entry = this.entries.get(media.id);
    const progress = changes.progress ?? entry?.progress ?? 0;
    const automatic = changes.status ? {} : statusChangesFor(entry, progress, totalUnits(media));
    const edited = { ...automatic, ...changes };
    const saved = await this.saveAsIs(media, { ...edited, ...listRules.changesFor(media, entry, edited) });
    // <-- La réponse peut révéler une diffusion terminée depuis le chargement de la liste : le dossier change alors de liste tout de suite -->
    if (saved.media.status === media.status) return saved;
    const refiling = listRules.changesFor(saved.media, saved, {});
    return Object.keys(refiling).length ? this.saveAsIs(saved.media, refiling) : saved;
  }

  /** Saves the changes alone: unlike `save`, no status, date or list follows from them (for notes and custom lists). */
  async saveAsIs(media: MediaSummary, changes: ListEntryChanges): Promise<ListEntry> {
    const saved = await saveListEntry(media.id, changes);
    this.entries.set(media.id, saved);
    return saved;
  }

  // <-- Dix dossiers par requête, par la file espacée : des dizaines de changements d'un coup dépasseraient la limite AniList -->
  /**
   * Saves many entries in the background. `saveFor` is asked right before each request, so an entry changed
   * meanwhile is not overwritten; null skips it. Aborting `signal` stops before the next request. Returns the media that failed.
   */
  async saveInBatches(mediaIds: number[], saveFor: (mediaId: number) => EntrySave | null, onProgress: (done: number) => void, signal?: AbortSignal): Promise<number[]> {
    const failedIds: number[] = [];
    for (let start = 0; start < mediaIds.length; start += entriesPerRequest) {
      await backgroundTurn(signal);
      if (signal?.aborted) break;
      const batchIds = mediaIds.slice(start, start + entriesPerRequest);
      const batch = batchIds.map(saveFor).filter((save): save is EntrySave => save !== null);
      const results = batch.length ? await this.saveBatch(batch) : [];
      results.forEach((result, index) => {
        if (result instanceof Error) failedIds.push(batch[index]!.mediaId);
        else this.entries.set(result.mediaId, result);
      });
      onProgress(start + batchIds.length);
    }
    return failedIds;
  }

  // <-- Si AniList refusait la requête groupée entière, chaque dossier repart seul plutôt que d'échouer en bloc -->
  private async saveBatch(batch: EntrySave[]): Promise<(ListEntry | Error)[]> {
    try {
      return await saveEntries(batch);
    } catch (error) {
      if (batch.length === 1) return [error instanceof Error ? error : new Error(String(error))];
      const results: (ListEntry | Error)[] = [];
      for (const save of batch) results.push(...(await this.saveBatch([save])));
      return results;
    }
  }

  /** Hides entries from AniList's status lists, or shows them again: fifty for the price of one request. */
  async setVisibility(entries: ListEntry[], isHidden: boolean, onProgress: (done: number) => void, signal?: AbortSignal): Promise<void> {
    for (let start = 0; start < entries.length; start += visibilitiesPerRequest) {
      await backgroundTurn(signal);
      if (signal?.aborted) return;
      const batch = entries.slice(start, start + visibilitiesPerRequest);
      for (const saved of await saveVisibility(batch.map((entry) => entry.id), isHidden)) {
        const entry = this.entries.get(saved.mediaId);
        if (entry) this.entries.set(saved.mediaId, { ...entry, ...saved });
      }
      onProgress(start + batch.length);
    }
  }

  async remove(entry: ListEntry): Promise<void> {
    await deleteListEntry(entry.id);
    this.entries.delete(entry.mediaId);
  }

  /** Records a read chapter (and its volume) unless the list is already at or past them. */
  async recordRead(media: MediaSummary, chapter: number, volume: number | null): Promise<WatchResult> {
    await this.load(media.type);
    const entry = this.entries.get(media.id);
    const changes: ListEntryChanges = {};
    if ((entry?.progress ?? 0) < chapter) changes.progress = chapter;
    if (volume && (entry?.progressVolumes ?? 0) < volume) changes.progressVolumes = volume;
    if (!Object.keys(changes).length) return 'alreadyWatched';
    await this.save(media, changes);
    return 'updated';
  }

  /** Records a finished episode unless the list is already at or past it. */
  async recordWatched(media: MediaSummary, episode: number): Promise<WatchResult> {
    await this.load(media.type);
    const entry = this.entries.get(media.id);
    const rewatchStart = rewatchStartChanges(entry, episode, totalUnits(media));
    if (rewatchStart) {
      await this.save(media, rewatchStart);
      return 'rewatchStarted';
    }
    // <-- Pendant un rewatch, la progression repart de 1 : l'anime se suit comme à la première fois -->
    if (entry && entry.progress >= episode) return 'alreadyWatched';
    await this.save(media, { progress: episode });
    return 'updated';
  }
}

export const mediaList = new MediaListStore();
