import type { ComparisonEntry } from '../api/types';

/** Anything but « à voir » means the user has started it. */
export const isSeen = (entry: ComparisonEntry) => entry.status !== 'PLANNING';

/** What taste analysis reads in a media. */
export type TastedMedia = Pick<ComparisonEntry['media'], 'genres' | 'tags'>;

export type TasteKind = 'genre' | 'tag';

export interface TasteFeature {
  name: string;
  kind: TasteKind;
  count: number;
  /** Mean 0–100 score of the scored titles with this feature, or null. */
  meanScore: number | null;
  /** How much the user seems to like it: score above their own mean, plus a bonus for how often they watch it. */
  weight: number;
}

export type TasteProfile = Map<string, TasteFeature>;

/** A tag counts (for tastes and filters) only when nearly every voter agrees it fits the media. */
export const strongTagRank = 80;
const frequencyBonus = 30;

export const featureKey = (kind: TasteKind, name: string) => `${kind}:${name}`;

/** The genres and strong, spoiler-free tags of a media, as profile keys. */
export function featuresOf(media: TastedMedia): [TasteKind, string][] {
  const tags = media.tags.filter((tag) => tag.rank >= strongTagRank && !tag.isMediaSpoiler).map((tag): [TasteKind, string] => ['tag', tag.name]);
  return [...media.genres.map((genre): [TasteKind, string] => ['genre', genre]), ...tags];
}

export function tasteProfile(entries: ComparisonEntry[]): TasteProfile {
  const seen = entries.filter(isSeen);
  const scored = seen.filter((entry) => entry.score100 > 0);
  const overallMean = scored.length ? scored.reduce((sum, entry) => sum + entry.score100, 0) / scored.length : 0;

  const totals = new Map<string, { kind: TasteKind; name: string; count: number; scoreSum: number; scoredCount: number }>();
  for (const entry of seen) {
    for (const [kind, name] of featuresOf(entry.media)) {
      const key = featureKey(kind, name);
      const total = totals.get(key) ?? { kind, name, count: 0, scoreSum: 0, scoredCount: 0 };
      total.count++;
      if (entry.score100) {
        total.scoreSum += entry.score100;
        total.scoredCount++;
      }
      totals.set(key, total);
    }
  }

  const profile: TasteProfile = new Map();
  for (const [key, total] of totals) {
    const meanScore = total.scoredCount ? total.scoreSum / total.scoredCount : null;
    const liking = meanScore !== null && total.scoredCount >= 2 && overallMean ? meanScore - overallMean : 0;
    const weight = liking + frequencyBonus * (total.count / seen.length);
    profile.set(key, { name: total.name, kind: total.kind, count: total.count, meanScore, weight });
  }
  return profile;
}
