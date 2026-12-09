import type { NotedList } from '../../api/queries/list';
import type { ListEntry, MediaListStatus, MediaSummary } from '../../api/types';
import { parseGroupWatchNote, partnerKey, type Partner } from '../../lib/groupWatchNote';
import type { NoteRewrite } from '../../state/sharedWatches.svelte';

/** Where the viewer's own list stands on an anime the friend noted as watched with them. */
export type CrossCheckSituation = 'notInList' | 'outsideGroupWatch' | 'friendMissing' | 'othersMissing';

export interface CrossCheckFind {
  media: MediaSummary;
  situation: CrossCheckSituation;
  friendStatus: MediaListStatus;
  friendProgress: number;
  /** People the friend noted on it whom the viewer hasn't noted (the viewer left out). */
  missingOthers: Partner[];
}

export interface OtherCandidate {
  partner: Partner;
  /** On how many of the kept anime the friend noted them. */
  count: number;
}

interface ViewerSide {
  viewerName: string;
  entryFor: (mediaId: number) => ListEntry | undefined;
  isGroupWatch: (mediaId: number) => boolean;
}

export const friendAsPartner = (list: NotedList): Partner => ({ name: list.user.name, isOnAniList: true });

function situationOf(entry: ListEntry | undefined, isGroupWatch: boolean, hasFriend: boolean, missingOthers: Partner[]): CrossCheckSituation | null {
  if (!entry) return 'notInList';
  if (!isGroupWatch) return 'outsideGroupWatch';
  if (!hasFriend) return 'friendMissing';
  return missingOthers.length ? 'othersMissing' : null;
}

/** The friend's anime whose group watch line names the viewer, and what the viewer's list lacks on each. */
export function findSharedWatches(list: NotedList, { viewerName, entryFor, isGroupWatch }: ViewerSide): CrossCheckFind[] {
  const viewerKey = partnerKey({ name: viewerName, isOnAniList: true });
  const friendKey = partnerKey(friendAsPartner(list));
  const finds: CrossCheckFind[] = [];
  for (const friendEntry of list.entries) {
    const friendPartners = parseGroupWatchNote(friendEntry.notes).partners;
    if (!friendPartners.some((partner) => partnerKey(partner) === viewerKey)) continue;
    const entry = entryFor(friendEntry.mediaId);
    const notedKeys = new Set(parseGroupWatchNote(entry?.notes ?? null).partners.map(partnerKey));
    const missingOthers = friendPartners.filter((partner) => {
      const key = partnerKey(partner);
      return key !== viewerKey && key !== friendKey && !notedKeys.has(key);
    });
    const situation = situationOf(entry, isGroupWatch(friendEntry.mediaId), notedKeys.has(friendKey), missingOthers);
    if (!situation) continue;
    finds.push({ media: friendEntry.media, situation, friendStatus: friendEntry.status, friendProgress: friendEntry.progress, missingOthers });
  }
  return finds.sort((a, b) => a.media.title.userPreferred.localeCompare(b.media.title.userPreferred, 'fr'));
}

/** Everyone else the friend noted on the kept anime, the most frequent first. */
export function otherCandidates(finds: CrossCheckFind[]): OtherCandidate[] {
  const candidates = new Map<string, OtherCandidate>();
  for (const find of finds) {
    for (const partner of find.missingOthers) {
      const known = candidates.get(partnerKey(partner));
      if (known) known.count++;
      else candidates.set(partnerKey(partner), { partner, count: 1 });
    }
  }
  return [...candidates.values()].sort((a, b) => b.count - a.count || a.partner.name.localeCompare(b.partner.name, 'fr'));
}

/** The notes to write: the friend and the kept others added, anime the viewer lacks added with the friend's status. */
export function crossCheckRewrites(finds: CrossCheckFind[], friend: Partner, keptOtherKeys: Set<string>): NoteRewrite[] {
  return finds.map((find) => ({
    media: find.media,
    partnersFrom: (noted) => [...noted, friend, ...find.missingOthers.filter((partner) => keptOtherKeys.has(partnerKey(partner)))],
    ...(find.situation === 'notInList' && { newEntry: { status: find.friendStatus, progress: find.friendProgress } }),
  }));
}
