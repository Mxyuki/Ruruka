import { fetchComparisonList } from '../api/queries/list';
import { fetchRecommendationCandidates, type CandidateSearch } from '../api/queries/recommendations';
import type { ComparisonEntry } from '../api/types';
import { favouriteFeatures, rankRecommendations, tasteFit } from '../lib/recommendations';
import { isSameWeek, readSavedPicks, writeSavedPicks, type ForYouPick } from '../lib/savedPicks';
import { isSeen, strongTagRank, tasteProfile, type TasteProfile } from '../lib/tasteProfile';
import { mediaList } from './mediaList.svelte';
import { session } from './session.svelte';
import { toasts } from './toasts.svelte';

const pickCount = 100;
/** With fewer titles watched, the tastes drawn from them would be guesswork. */
const minimumSeenCount = 5;
const searchedTagCount = 5;
const searchedGenreCount = 3;
/** Planned titles are first ranked from the list itself; only the best have their seasons checked. */
const checkedPlannedCount = 100;

class NotEnoughHistoryError extends Error {
  constructor() {
    super(`Regarde au moins ${minimumSeenCount} anime pour que Mashutan devine tes goûts.`);
  }
}

function candidateSearches(profile: TasteProfile): CandidateSearch[] {
  const tags = favouriteFeatures(profile, 'tag', searchedTagCount);
  const genres = favouriteFeatures(profile, 'genre', searchedGenreCount);
  return [
    ...tags.map((name): CandidateSearch => ({ kind: 'tag', name, sort: 'SCORE_DESC' })),
    ...genres.map((name): CandidateSearch => ({ kind: 'genre', name, sort: 'SCORE_DESC' })),
    // <-- Les mieux notés d'un genre sont souvent déjà vus ou des suites : les plus populaires élargissent la fouille -->
    ...genres.map((name): CandidateSearch => ({ kind: 'genre', name, sort: 'POPULARITY_DESC' })),
  ];
}

const bestPlannedIds = (list: ComparisonEntry[], profile: TasteProfile) =>
  list
    .filter((entry) => entry.status === 'PLANNING')
    .map((entry) => ({ id: entry.mediaId, fit: tasteFit(entry.media, profile) }))
    .sort((a, b) => b.fit - a.fit)
    .slice(0, checkedPlannedCount)
    .map((planned) => planned.id);

class ForYou {
  private all = $state.raw<ForYouPick[] | null>(null);
  private drawnAt = 0;
  private ownerId: number | null = null;
  private pending: Promise<void> | null = null;

  /** The recommendations, best first, without the titles started or dropped since they were drawn up. Null until loaded. */
  picks = $derived(this.all?.filter((pick) => (mediaList.entryFor(pick.media.id)?.status ?? 'PLANNING') === 'PLANNING') ?? null);

  /** Keeps this week's recommendations, kept from an earlier launch or new; `force` starts over from a fresh list. */
  load(force = false): Promise<void> {
    this.pending ??= this.prepare(force).finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  /** At launch: draws up new recommendations when a week has started since the kept ones. */
  async refreshWeekly(): Promise<void> {
    try {
      await this.load();
    } catch (error) {
      // <-- Un carnet encore trop vide n'est pas une panne : la page « Pour toi » l'explique quand on l'ouvre -->
      if (!(error instanceof NotEnoughHistoryError)) toasts.error(error, 'Impossible de préparer « Pour toi »');
    }
  }

  private async prepare(force: boolean): Promise<void> {
    const viewer = session.viewer;
    if (!viewer) throw new Error('Tu n’es pas connecté·e.');
    if (this.ownerId !== viewer.id) this.restore(viewer.id);

    if (!force && this.all && isSameWeek(this.drawnAt, Date.now())) {
      await mediaList.load('ANIME');
      return;
    }
    try {
      await this.investigate(viewer.id, viewer.name, force);
    } catch (error) {
      if (force || !this.all) throw error;
      await mediaList.load('ANIME');
      toasts.error(error, '« Pour toi » n’a pas pu être renouvelé, voici les pistes de la dernière fois');
    }
  }

  private restore(viewerId: number): void {
    const saved = readSavedPicks(viewerId);
    this.all = saved?.picks ?? null;
    this.drawnAt = saved?.drawnAt ?? 0;
    this.ownerId = viewerId;
  }

  private async investigate(viewerId: number, viewerName: string, force: boolean): Promise<void> {
    await mediaList.load('ANIME', force);

    const cacheMinutes = force ? 0 : (session.settings?.compareCacheMinutes ?? 10);
    const { entries } = await fetchComparisonList(viewerName, 'ANIME', session.scoreFormat, cacheMinutes);
    if (entries.filter(isSeen).length < minimumSeenCount) throw new NotEnoughHistoryError();
    // <-- Un anime abandonné ne doit pas faire passer ses genres pour des préférences -->
    const profile = tasteProfile(entries.filter((entry) => entry.status !== 'DROPPED'));
    const candidates = await fetchRecommendationCandidates(candidateSearches(profile), bestPlannedIds(entries, profile), strongTagRank);

    // <-- Seuls le résumé et les raisons sont gardés, pas les centaines de candidats -->
    const picks = rankRecommendations(candidates, entries, profile, pickCount).map(({ media, reasons }) => {
      const { genres: _genres, tags: _tags, relations: _relations, popularity: _popularity, ...summary } = media;
      return { media: summary, reasons };
    });
    this.all = picks;
    this.drawnAt = Date.now();
    this.keep(viewerId, picks);
  }

  private keep(viewerId: number, picks: ForYouPick[]): void {
    try {
      writeSavedPicks({ viewerId, drawnAt: this.drawnAt, picks });
    } catch (error) {
      toasts.error(error, 'Impossible de garder « Pour toi » pour le prochain lancement');
    }
  }
}

export const forYou = new ForYou();
