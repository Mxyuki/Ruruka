import { SvelteMap } from 'svelte/reactivity';
import { fetchLastWatchedTimes } from '../api/queries/activity';
import { fetchPartnerList, type PartnerList } from '../api/queries/list';
import type { ListEntry, MediaListStatus, MediaSummary } from '../api/types';
import { parseGroupWatchNote, partnerKey, uniquePartners, writeGroupWatchNote, type Partner } from '../lib/groupWatchNote';
import { readSessionPartners, writeSessionPartners, type SessionPartners } from '../lib/sessionPartners';
import { mediaList } from './mediaList.svelte';
import { session } from './session.svelte';
import { toasts } from './toasts.svelte';

/** What is known about a partner's AniList list, by lower-case name. */
export type PartnerListState =
  | { status: 'loading' }
  | { status: 'ready'; list: PartnerList }
  | { status: 'failed'; message: string };

/** One note of a bulk update: the partners to write, from the ones noted at that moment. */
export interface NoteRewrite {
  media: MediaSummary;
  partnersFrom: (noted: Partner[]) => Partner[];
  /** Status and progress for an anime the viewer doesn't have in their list yet. */
  newEntry?: { status: MediaListStatus; progress: number };
}

export interface RewriteProgress {
  done: number;
  total: number;
}

const isInList = (entry: ListEntry, listName: string) => Boolean(entry.customLists?.some((list) => list.enabled && list.name === listName));

const enabledLists = (entry: ListEntry) => entry.customLists?.filter((list) => list.enabled).map((list) => list.name) ?? [];

const isOngoing = (entry: ListEntry) => entry.status === 'CURRENT' || entry.status === 'REPEATING' || entry.status === 'PAUSED';

class SharedWatchesStore {
  /** Partners met in sessions, waiting for the viewer to keep them or not. */
  suggestions = $state<SessionPartners[]>([]);
  /** When the viewer last watched an episode of each ongoing group watch, in Unix seconds. */
  lastWatched = $state<Map<number, number>>(new Map());
  listName = $derived(session.settings?.groupWatchListName ?? '');
  /** The chosen custom list still exists on AniList. */
  hasList = $derived(this.listName !== '' && session.customListNames('ANIME').includes(this.listName));
  entries = $derived(this.hasList ? mediaList.list('ANIME').filter((entry) => isInList(entry, this.listName)) : []);
  /** The bulk note update running now, if any. */
  rewriteProgress = $state<RewriteProgress | null>(null);
  private partnerLists = new SvelteMap<string, PartnerListState>();

  init(): void {
    const viewerId = session.viewer?.id;
    if (viewerId) this.suggestions = readSessionPartners(viewerId);
  }

  isGroupWatch(mediaId: number): boolean {
    const entry = mediaList.entryFor(mediaId);
    return Boolean(entry && this.hasList && isInList(entry, this.listName));
  }

  partnersOf(entry: ListEntry | undefined): Partner[] {
    return parseGroupWatchNote(entry?.notes ?? null).partners;
  }

  partnerList(name: string): PartnerListState | undefined {
    return this.partnerLists.get(name.toLowerCase());
  }

  /** Lower-case AniList names noted as having watched this anime with the viewer. */
  aniListPartnersOf(mediaId: number): Set<string> {
    const partners = this.partnersOf(mediaList.entryFor(mediaId)).filter((partner) => partner.isOnAniList);
    return new Set(partners.map((partner) => partner.name.toLowerCase()));
  }

  avatarOf(partner: Partner): string | null {
    if (!partner.isOnAniList) return null;
    const state = this.partnerList(partner.name);
    return state?.status === 'ready' ? state.list.user.avatar.medium : null;
  }

  async chooseList(listName: string): Promise<void> {
    await session.updateSettings({ groupWatchListName: listName });
  }

  // <-- La note AniList garde les participants : la ligne « Vu avec » est réécrite, la note perso reste derrière -->
  async savePartners(entry: ListEntry, partners: Partner[]): Promise<void> {
    const { personalNote } = parseGroupWatchNote(entry.notes);
    await mediaList.saveAsIs(entry.media, { notes: writeGroupWatchNote({ partners, personalNote }) });
    void this.loadPartnerLists();
  }

  /** The rewrites that put `to` in place of `from` on every group watch, for a new AniList name or a newly linked account. */
  renameRewrites(from: Partner, to: Partner): NoteRewrite[] {
    const fromKey = partnerKey(from);
    return this.entries
      .filter((entry) => this.partnersOf(entry).some((partner) => partnerKey(partner) === fromKey))
      .map((entry) => ({ media: entry.media, partnersFrom: (noted) => noted.map((partner) => (partnerKey(partner) === fromKey ? to : partner)) }));
  }

  // <-- Réécriture en série par la file espacée : des dizaines de notes d'un coup dépasseraient la limite AniList -->
  /** Rewrites the notes one by one, adding each anime to the group watch list when needed. Returns how many failed. */
  async rewriteNotes(rewrites: NoteRewrite[]): Promise<number> {
    if (this.rewriteProgress) throw new Error('Une mise à jour des notes est déjà en cours.');
    this.rewriteProgress = { done: 0, total: rewrites.length };
    let failedCount = 0;
    let done = 0;
    try {
      for (const rewrite of rewrites) {
        try {
          await this.rewriteNote(rewrite);
        } catch (error) {
          failedCount++;
          toasts.error(error, `Impossible de réécrire la note de ${rewrite.media.title.userPreferred}`);
        }
        this.rewriteProgress = { done: ++done, total: rewrites.length };
      }
    } finally {
      this.rewriteProgress = null;
      void this.loadPartnerLists();
    }
    return failedCount;
  }

  private async rewriteNote({ media, partnersFrom, newEntry }: NoteRewrite): Promise<void> {
    const entry = mediaList.entryFor(media.id);
    const { partners, personalNote } = parseGroupWatchNote(entry?.notes ?? null);
    const notes = writeGroupWatchNote({ partners: partnersFrom(partners), personalNote });
    const isListed = Boolean(entry && this.hasList && isInList(entry, this.listName));
    if (entry && isListed && notes === (entry.notes ?? '')) return;
    const customLists = this.hasList && !isListed ? [...(entry ? enabledLists(entry) : []), this.listName] : undefined;
    const added = entry ? {} : (newEntry ?? { status: 'PLANNING' as const, progress: 0 });
    await mediaList.saveAsIs(media, { ...added, notes, ...(customLists && { customLists }) }, 'background');
  }

  /** Loads the AniList entries of every AniList partner for the group watches they share with the viewer. */
  async loadPartnerLists(): Promise<void> {
    const idsByName = new Map<string, { name: string; ids: number[] }>();
    for (const entry of this.entries) {
      for (const partner of this.partnersOf(entry)) {
        if (!partner.isOnAniList) continue;
        const key = partner.name.toLowerCase();
        const known = idsByName.get(key) ?? { name: partner.name, ids: [] };
        known.ids.push(entry.mediaId);
        idsByName.set(key, known);
      }
    }
    await Promise.all([...idsByName].map(([key, { name, ids }]) => this.loadPartnerList(key, name, ids)));
  }

  private async loadPartnerList(key: string, name: string, ids: number[]): Promise<void> {
    if (this.partnerLists.get(key)?.status !== 'ready') this.partnerLists.set(key, { status: 'loading' });
    try {
      this.partnerLists.set(key, { status: 'ready', list: await fetchPartnerList(name, ids, session.scoreFormat) });
    } catch (error) {
      this.partnerLists.set(key, { status: 'failed', message: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Reads when the viewer last watched an episode of each ongoing group watch. */
  async loadLastWatched(): Promise<void> {
    const viewerId = session.viewer?.id;
    const ids = this.entries.filter(isOngoing).map((entry) => entry.mediaId);
    if (!viewerId || !ids.length) return;
    try {
      this.lastWatched = await fetchLastWatchedTimes(viewerId, ids);
    } catch (error) {
      toasts.error(error, 'Impossible de retrouver tes derniers épisodes');
    }
  }

  /** Called when an episode is finished in a session: the others are offered on the group watch page later. */
  rememberSessionPartners(media: MediaSummary, names: string[]): void {
    const viewer = session.viewer;
    if (!viewer || !session.settings?.areSessionPartnersRemembered) return;
    const known = this.partnersOf(mediaList.entryFor(media.id)).filter((partner) => partner.isOnAniList).map((partner) => partner.name.toLowerCase());
    const newNames = names.filter((name) => name.toLowerCase() !== viewer.name.toLowerCase() && !known.includes(name.toLowerCase()));
    if (!newNames.length) return;
    const previous = this.suggestions.find((suggestion) => suggestion.mediaId === media.id);
    const merged = [...new Set([...(previous?.names ?? []), ...newNames])];
    const suggestion: SessionPartners = { mediaId: media.id, title: media.title.userPreferred, coverUrl: media.coverImage.medium, names: merged, seenAt: Date.now() };
    this.keepSuggestions([suggestion, ...this.suggestions.filter((other) => other.mediaId !== media.id)]);
  }

  /** Adds the kept names to the anime's note, and the anime to the group watch list when it isn't in it. */
  async acceptSuggestion(suggestion: SessionPartners, keptNames: string[]): Promise<void> {
    const entry = mediaList.entryFor(suggestion.mediaId);
    if (!entry) throw new Error('Cet anime n’est plus dans ta liste.');
    const { partners, personalNote } = parseGroupWatchNote(entry.notes);
    const added = keptNames.map((name): Partner => ({ name, isOnAniList: true }));
    const notes = writeGroupWatchNote({ partners: uniquePartners([...partners, ...added]), personalNote });
    const customLists = this.hasList && !isInList(entry, this.listName) ? [...enabledLists(entry), this.listName] : undefined;
    await mediaList.saveAsIs(entry.media, { notes, ...(customLists && { customLists }) });
    this.dismissSuggestion(suggestion.mediaId);
    void this.loadPartnerLists();
  }

  dismissSuggestion(mediaId: number): void {
    this.keepSuggestions(this.suggestions.filter((suggestion) => suggestion.mediaId !== mediaId));
  }

  private keepSuggestions(suggestions: SessionPartners[]): void {
    this.suggestions = suggestions;
    const viewerId = session.viewer?.id;
    if (!viewerId) return;
    try {
      writeSessionPartners(viewerId, suggestions);
    } catch (error) {
      toasts.error(error, 'Impossible de retenir les amis de la séance');
    }
  }
}

export const sharedWatches = new SharedWatchesStore();
