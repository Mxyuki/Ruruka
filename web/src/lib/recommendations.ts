import type { ComparisonEntry, MediaListStatus } from '../api/types';
import { featureKey, featuresOf, type TastedMedia, type TasteKind, type TasteProfile } from './tasteProfile';

/** What ranking needs to know about a candidate. */
export type RankableMedia = TastedMedia &
  Pick<ComparisonEntry['media'], 'id' | 'format' | 'status' | 'averageScore'> & {
    relations: { edges: { relationType: string; node: { id: number; type: string } }[] };
  };

export interface RankedMedia<T> {
  media: T;
  /** The genres and tags that put it here, the viewer's favourites first. */
  reasons: string[];
  score: number;
}

/** Below this public average, a title isn't suggested however well its genres fit. */
const minimumAverage = 65;
const typicalAverage = 70;
/** How much one point of public average counts against the taste fit. */
const averageWeight = 0.5;
/** Pulls down a media known by a single feature, which would otherwise count as a perfect fit. */
const featureSmoothing = 2;
const minimumFeatureCount = 3;
const reasonCount = 2;

// <-- Un anime encore en cours ne compte pas : sa suite viendrait trop tôt. En rewatch, il a déjà été fini -->
const finishedStatuses: MediaListStatus[] = ['COMPLETED', 'REPEATING'];

type ListedStatus = Pick<ComparisonEntry, 'mediaId' | 'status'>;

export const finishedMediaIds = (list: ListedStatus[]) =>
  new Set(list.filter((entry) => finishedStatuses.includes(entry.status)).map((entry) => entry.mediaId));

// <-- Ces mots-clés AniList décrivent la distribution et collent à presque tout : ils passeraient pour des goûts sans rien dire -->
const uninformativeTags = new Set([
  'Male Protagonist',
  'Female Protagonist',
  'Primarily Male Cast',
  'Primarily Female Cast',
  'Primarily Adult Cast',
  'Primarily Teen Cast',
  'Primarily Child Cast',
  'Heterosexual',
]);

const isTelling = (kind: TasteKind, name: string) => kind === 'genre' || !uninformativeTags.has(name);

const tellingFeaturesOf = (media: TastedMedia) => featuresOf(media).filter(([kind, name]) => isTelling(kind, name));

/** The genres or tags the viewer likes most, among those met often enough to mean something. */
export function favouriteFeatures(profile: TasteProfile, kind: TasteKind, limit: number): string[] {
  return [...profile.values()]
    .filter((feature) => feature.kind === kind && isTelling(kind, feature.name) && feature.count >= minimumFeatureCount && feature.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map((feature) => feature.name);
}

/** How well the genres and tags of a media fit the profile; one the viewer never met counts for nothing. */
export function tasteFit(media: TastedMedia, profile: TasteProfile): number {
  const features = tellingFeaturesOf(media);
  const total = features.reduce((sum, [kind, name]) => sum + (profile.get(featureKey(kind, name))?.weight ?? 0), 0);
  return total / (features.length + featureSmoothing);
}

function reasonsFor(media: TastedMedia, profile: TasteProfile): string[] {
  return tellingFeaturesOf(media)
    .map(([kind, name]) => profile.get(featureKey(kind, name)))
    .filter((feature) => feature !== undefined && feature.weight > 0)
    .sort((a, b) => b!.weight - a!.weight)
    .slice(0, reasonCount)
    .map((feature) => feature!.name);
}

// <-- Une suite n'est proposée que si la saison d'avant est finie : sinon c'est cette saison-là qui est la bonne piste -->
/** Whether the viewer could start this media today: it is out, and every anime it is a sequel to is finished. */
export function canBeStarted(media: Pick<RankableMedia, 'format' | 'status' | 'relations'>, finishedIds: Set<number>): boolean {
  if (media.format === 'MUSIC' || media.status === 'NOT_YET_RELEASED' || media.status === 'CANCELLED') return false;
  return media.relations.edges.every((edge) => edge.relationType !== 'PREQUEL' || edge.node.type !== 'ANIME' || finishedIds.has(edge.node.id));
}

/**
 * The `limit` best candidates the viewer could start: never seen (planned ones stay in), good enough, and not a
 * sequel to something they haven't finished. Candidates may repeat.
 */
export function rankRecommendations<T extends RankableMedia>(candidates: T[], list: ComparisonEntry[], profile: TasteProfile, limit: number): RankedMedia<T>[] {
  const statusById = new Map(list.map((entry) => [entry.mediaId, entry.status]));
  const finishedIds = finishedMediaIds(list);
  const unique = new Map(candidates.map((media) => [media.id, media]));

  return [...unique.values()]
    .filter((media) => (statusById.get(media.id) ?? 'PLANNING') === 'PLANNING')
    .filter((media) => (media.averageScore ?? 0) >= minimumAverage && canBeStarted(media, finishedIds))
    .map((media) => ({
      media,
      reasons: reasonsFor(media, profile),
      score: tasteFit(media, profile) + averageWeight * ((media.averageScore ?? 0) - typicalAverage),
    }))
    .filter((ranked) => ranked.reasons.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
