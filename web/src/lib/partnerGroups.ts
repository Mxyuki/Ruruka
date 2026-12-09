/** People asked together in one paged AniList request: their indexes and every anime any of them shares. */
export interface PartnerGroup {
  indexes: number[];
  mediaIds: number[];
}

const entriesPerPage = 50;

// <-- Au pire, chaque personne du groupe a chaque anime du groupe : on ne regroupe que si ce pire cas ne coûte pas plus -->
const worstPageCount = (peopleCount: number, mediaCount: number) => Math.max(1, Math.ceil((peopleCount * mediaCount) / entriesPerPage));

interface Draft {
  indexes: number[];
  mediaIds: Set<number>;
}

const costOf = (draft: Draft) => worstPageCount(draft.indexes.length, draft.mediaIds.size);

const mergeOf = (a: Draft, b: Draft): Draft => ({ indexes: [...a.indexes, ...b.indexes], mediaIds: new Set([...a.mediaIds, ...b.mediaIds]) });

/**
 * Groups people so that asking each group with `userId_in` never takes more pages than asking each person
 * alone. AniList returns every person × anime pair of a group, so only people sharing anime gain from it.
 */
export function groupPartnersByCost(mediaIdsByPerson: number[][]): PartnerGroup[] {
  let drafts: Draft[] = mediaIdsByPerson.map((mediaIds, index) => ({ indexes: [index], mediaIds: new Set(mediaIds) }));
  for (;;) {
    let best: { first: number; second: number; merged: Draft; saving: number } | null = null;
    for (let first = 0; first < drafts.length; first++) {
      for (let second = first + 1; second < drafts.length; second++) {
        const merged = mergeOf(drafts[first]!, drafts[second]!);
        const saving = costOf(drafts[first]!) + costOf(drafts[second]!) - costOf(merged);
        if (saving >= 0 && (!best || saving > best.saving)) best = { first, second, merged, saving };
      }
    }
    if (!best) break;
    const { first, second, merged } = best;
    drafts = [...drafts.filter((_, index) => index !== first && index !== second), merged];
  }
  return drafts.map((draft) => ({ indexes: draft.indexes, mediaIds: [...draft.mediaIds].sort((a, b) => a - b) }));
}
