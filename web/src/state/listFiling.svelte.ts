import { visibilitiesPerRequest } from '../api/queries/list';
import type { MediaType } from '../api/types';
import { enabledListNames, type FilingIssue } from '../lib/listRules';
import { hasReleaseChanged, readReleaseStatuses, releaseStatusesOf, writeReleaseStatuses } from '../lib/releaseStatuses';
import { listRules } from './listRules.svelte';
import { mediaList, type BulkProgress } from './mediaList.svelte';
import { session } from './session.svelte';
import { toasts } from './toasts.svelte';

const isVisibilityOnly = (issue: FilingIssue) => !issue.leaves.length && !issue.joins.length;

/** How many requests AniList will count to fix these: one per entry changing lists, one per fifty only hidden or shown. */
export function filingRequestCount(issues: FilingIssue[]): number {
  const visibilityCount = (visibility: FilingIssue['visibility']) => issues.filter((issue) => isVisibilityOnly(issue) && issue.visibility === visibility).length;
  const moveCount = issues.filter((issue) => !isVisibilityOnly(issue)).length;
  return moveCount + Math.ceil(visibilityCount('hide') / visibilitiesPerRequest) + Math.ceil(visibilityCount('show') / visibilitiesPerRequest);
}

/** Checks the viewer's list against their rules, and moves what is out of place. */
class ListFilingStore {
  /** The bulk fix running now, if any. */
  progress = $state<BulkProgress | null>(null);
  private stopper: AbortController | null = null;
  private animeIssues = $derived(this.issuesOf('ANIME'));
  private mangaIssues = $derived(this.issuesOf('MANGA'));

  /** The entries out of place in the loaded list; nothing is asked to AniList. */
  issues(type: MediaType): FilingIssue[] {
    return type === 'ANIME' ? this.animeIssues : this.mangaIssues;
  }

  async fixOne({ entry }: FilingIssue): Promise<void> {
    await mediaList.saveAsIs(entry.media, listRules.changesFor(entry.media, entry, {}));
  }

  // <-- Du plus ancien au plus récent : AniList peut dater chaque correction, et « Derniers modifiés » garde ainsi son ordre -->
  /** Fixes many entries in the background. Returns how many were fixed. */
  async fixAll(issues: FilingIssue[]): Promise<number> {
    if (this.progress) throw new Error('Un rangement est déjà en cours.');
    const ordered = [...issues].sort((a, b) => a.entry.updatedAt - b.entry.updatedAt);
    const moved = ordered.filter((issue) => !isVisibilityOnly(issue));
    const stopper = new AbortController();
    this.stopper = stopper;
    let done = 0;
    const report = (count: number, remainingRequests: number) => (this.progress = { done: count, total: issues.length, remainingRequests });
    report(0, filingRequestCount(issues));
    try {
      for (const visibility of ['hide', 'show'] as const) {
        const entries = ordered.filter((issue) => isVisibilityOnly(issue) && issue.visibility === visibility).map((issue) => issue.entry);
        const before = done;
        await mediaList.setVisibility(entries, visibility === 'hide', (count) => report((done = before + count), moved.length), stopper.signal);
      }
      const before = done;
      const failedIds = await mediaList.saveInBatches(
        moved.map((issue) => issue.entry.mediaId),
        (mediaId) => this.saveFor(mediaId),
        (count) => report((done = before + count), moved.length - count),
        stopper.signal,
      );
      this.reportFailures(moved, failedIds);
      return done - failedIds.length;
    } finally {
      this.progress = null;
      this.stopper = null;
    }
  }

  /** Ends the bulk fix after the request under way; what is already fixed stays so. */
  stop(): void {
    this.stopper?.abort();
  }

  /**
   * Files on its own what changed list because its release started or ended since the last look, on the loaded lists.
   * Other misplaced entries wait for the viewer on the filing page.
   */
  async followReleases(): Promise<void> {
    for (const type of ['ANIME', 'MANGA'] as const) {
      if (!mediaList.isLoaded(type)) continue;
      try {
        await this.fileChangedReleases(type);
      } catch (error) {
        toasts.error(error, 'Impossible de ranger les dossiers dont la diffusion a changé');
      }
    }
  }

  private async fileChangedReleases(type: MediaType): Promise<void> {
    const viewerId = session.viewer?.id;
    if (!viewerId || this.progress) return;
    const known = readReleaseStatuses(viewerId, type);
    const changedIssues = () => this.issues(type).filter((issue) => hasReleaseChanged(issue.entry, known));
    const issues = changedIssues();
    if (issues.length) {
      await this.fixAll(issues);
      this.announceMoves(issues);
    }
    const unfiledIds = new Set(changedIssues().map((issue) => issue.entry.mediaId));
    writeReleaseStatuses(viewerId, type, releaseStatusesOf(mediaList.list(type), known, unfiledIds));
  }

  private announceMoves(issues: FilingIssue[]): void {
    const moved = issues.map((issue) => mediaList.entryFor(issue.entry.mediaId)).filter((entry) => entry !== undefined && !listRules.issueOf(entry));
    const [entry] = moved;
    if (!entry) return;
    const lists = enabledListNames(entry).filter((name) => listRules.isRuled(entry.media.type, name));
    const place = lists.length ? `est maintenant dans « ${lists.join(' », « ')} »` : 'a quitté sa liste';
    toasts.success(moved.length === 1 ? `Sa diffusion a changé : ${entry.media.title.userPreferred} ${place}.` : `${moved.length} dossiers ont changé de liste avec leur diffusion.`);
  }

  private issuesOf(type: MediaType): FilingIssue[] {
    if (!listRules.activeRules(type).length) return [];
    return mediaList
      .list(type)
      .map((entry) => listRules.issueOf(entry))
      .filter((issue): issue is FilingIssue => issue !== null);
  }

  private saveFor(mediaId: number) {
    const entry = mediaList.entryFor(mediaId);
    const changes = entry ? listRules.changesFor(entry.media, entry, {}) : {};
    return Object.keys(changes).length ? { mediaId, ...changes } : null;
  }

  private reportFailures(issues: FilingIssue[], failedIds: number[]): void {
    if (!failedIds.length) return;
    const titles = issues.filter((issue) => failedIds.includes(issue.entry.mediaId)).map((issue) => issue.entry.media.title.userPreferred);
    toasts.error(new Error(titles.join(', ')), `${titles.length} dossier(s) n’ont pas pu être rangés`);
  }
}

export const listFiling = new ListFilingStore();
