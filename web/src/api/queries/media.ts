import { gql, gqlBackground } from '../client';
import { cached, invalidate, minuteMs } from '../cache';
import type { AiringEpisode, FuzzyDate, MediaFormat, MediaListStatus, MediaSummary, MediaTitle, MediaType, NamedNode, PageInfo } from '../types';
import { mediaSummaryFields } from './fragments';

export interface Ranking {
  rank: number;
  type: 'RATED' | 'POPULAR';
  allTime: boolean;
  season: string | null;
  year: number | null;
  format: string;
  context: string;
}

export interface MediaTag {
  name: string;
  rank: number;
  category: string | null;
  isMediaSpoiler: boolean;
  isGeneralSpoiler: boolean;
}

export interface CharacterEdge {
  role: string;
  node: NamedNode;
  voiceActors: NamedNode[];
}

export interface StaffEdge {
  role: string;
  node: NamedNode;
}

export interface RelationEdge {
  relationType: string;
  node: MediaSummary;
}

export interface StudioNode {
  id: number;
  name: string;
}

export interface ExternalLink {
  site: string;
  url: string;
  type: string | null;
  icon: string | null;
  color: string | null;
}

export interface MediaDetails extends MediaSummary {
  idMal: number | null;
  description: string | null;
  coverImage: MediaSummary['coverImage'] & { extraLarge: string };
  duration: number | null;
  volumes: number | null;
  source: string | null;
  genres: string[];
  meanScore: number | null;
  popularity: number | null;
  favourites: number | null;
  isFavourite: boolean;
  hashtag: string | null;
  countryOfOrigin: string | null;
  startDate: FuzzyDate;
  endDate: FuzzyDate;
  studios: StudioNode[];
  producers: StudioNode[];
  rankings: Ranking[];
  tags: MediaTag[];
  trailer: { id: string; site: string; thumbnail: string } | null;
  externalLinks: ExternalLink[];
  stats: {
    scoreDistribution: { score: number; amount: number }[];
    statusDistribution: { status: MediaListStatus; amount: number }[];
  };
  characters: CharacterEdge[];
  staff: StaffEdge[];
  relations: RelationEdge[];
  recommendations: MediaSummary[];
}

const mediaQuery = `
  query ($id: Int) {
    Media(id: $id) {
      ${mediaSummaryFields}
      idMal
      description(asHtml: true)
      coverImage { extraLarge large medium color }
      duration
      volumes
      source
      genres
      meanScore
      popularity
      favourites
      isFavourite
      hashtag
      countryOfOrigin
      startDate { year month day }
      endDate { year month day }
      studios { edges { isMain node { id name } } }
      rankings { rank type allTime season year format context }
      tags { name rank category isMediaSpoiler isGeneralSpoiler }
      trailer { id site thumbnail }
      externalLinks { site url type icon color }
      stats {
        scoreDistribution { score amount }
        statusDistribution { status amount }
      }
      characters(sort: [ROLE, RELEVANCE, ID], perPage: 24) {
        edges {
          role
          node { id name { userPreferred } image { medium } }
          voiceActors(language: JAPANESE, sort: [RELEVANCE, ID]) { id name { userPreferred } image { medium } }
        }
      }
      staff(sort: [RELEVANCE, ID], perPage: 12) {
        edges { role node { id name { userPreferred } image { medium } } }
      }
      relations {
        edges { relationType(version: 2) node { ${mediaSummaryFields} } }
      }
      recommendations(sort: [RATING_DESC, ID], perPage: 12) {
        nodes { mediaRecommendation { ${mediaSummaryFields} } }
      }
    }
  }
`;

interface RawMedia extends Omit<MediaDetails, 'studios' | 'producers' | 'stats' | 'characters' | 'staff' | 'relations' | 'recommendations'> {
  stats: {
    scoreDistribution: MediaDetails['stats']['scoreDistribution'] | null;
    statusDistribution: MediaDetails['stats']['statusDistribution'] | null;
  };
  studios: { edges: { isMain: boolean; node: StudioNode }[] };
  characters: { edges: CharacterEdge[] };
  staff: { edges: StaffEdge[] };
  relations: { edges: RelationEdge[] };
  recommendations: { nodes: { mediaRecommendation: MediaSummary | null }[] };
}

// <-- AniList ne sait pas filtrer studios et producteurs dans une même requête : on les sépare ici -->
export function fetchMedia(id: number): Promise<MediaDetails> {
  return cached(`media:${id}`, 10 * minuteMs, async () => {
    const { Media } = await gql<{ Media: RawMedia }>(mediaQuery, { id });
    const studiosWhere = (isMain: boolean) => Media.studios.edges.filter((edge) => edge.isMain === isMain).map((edge) => edge.node);
    return {
      ...Media,
      studios: studiosWhere(true),
      producers: studiosWhere(false),
      // <-- Un média tout juste ajouté n'a encore aucune note ni aucun statut : AniList renvoie null au lieu d'une liste vide -->
      stats: {
        scoreDistribution: Media.stats.scoreDistribution ?? [],
        statusDistribution: Media.stats.statusDistribution ?? [],
      },
      characters: Media.characters.edges,
      staff: Media.staff.edges,
      relations: Media.relations.edges,
      recommendations: Media.recommendations.nodes.flatMap((node) => (node.mediaRecommendation ? [node.mediaRecommendation] : [])),
    };
  });
}

const prequelQuery = `
  query ($id: Int) {
    Media(id: $id) {
      relations {
        edges { relationType(version: 2) node { id type bannerImage } }
      }
    }
  }
`;

type PrequelNode = Pick<MediaSummary, 'id' | 'type' | 'bannerImage'>;

// <-- Une très longue série ne doit pas coûter une rafale de requêtes à l'ouverture de la page -->
const maxPrequelLookups = 15;

function prequelIn(edges: { relationType: string; node: PrequelNode }[], type: MediaType): PrequelNode | null {
  return edges.find((edge) => edge.relationType === 'PREQUEL' && edge.node.type === type)?.node ?? null;
}

/** The banner of the closest earlier season that has one; null when none does. */
export function fetchInheritedBanner(media: MediaDetails): Promise<string | null> {
  return cached(`inheritedBanner:${media.id}`, 60 * minuteMs, async () => {
    const seenIds = new Set([media.id]);
    let prequel = prequelIn(media.relations, media.type);
    for (let lookup = 0; lookup <= maxPrequelLookups; lookup++) {
      if (!prequel || seenIds.has(prequel.id)) return null;
      if (prequel.bannerImage) return prequel.bannerImage;
      seenIds.add(prequel.id);
      if (lookup === maxPrequelLookups) return null;
      const { Media } = await gql<{ Media: { relations: { edges: { relationType: string; node: PrequelNode }[] } } }>(prequelQuery, { id: prequel.id });
      prequel = prequelIn(Media.relations.edges, media.type);
    }
    return null;
  });
}

/** Another anime of the same franchise. */
export interface FranchiseEntry {
  id: number;
  format: MediaFormat | null;
  episodes: number | null;
  title: Pick<MediaTitle, 'romaji' | 'english'>;
  /** An earlier season (or film) of the anime asked for, at any distance the query sees. */
  isPrequel: boolean;
}

interface FranchiseNode extends Omit<FranchiseEntry, 'isPrequel'> {
  type: MediaType;
}

interface FranchiseEdge<T> {
  relationType: string;
  node: T;
}

const franchiseNodeFields = 'id type format episodes title { romaji english }';
const franchiseQuery = `
  query ($id: Int) {
    Media(id: $id) {
      relations {
        edges {
          relationType(version: 2)
          node { ${franchiseNodeFields} relations { edges { relationType(version: 2) node { ${franchiseNodeFields} } } } }
        }
      }
    }
  }
`;

/** The other anime of a franchise, in one request: two steps away, the source manga lists every adaptation. */
export function fetchFranchise(id: number): Promise<FranchiseEntry[]> {
  return cached(`franchise:${id}`, 60 * minuteMs, async () => {
    type NearNode = FranchiseNode & { relations: { edges: FranchiseEdge<FranchiseNode>[] } };
    const { Media } = await gql<{ Media: { relations: { edges: FranchiseEdge<NearNode>[] } } }>(franchiseQuery, { id });
    const entries = new Map<number, FranchiseEntry>();
    const add = ({ type, id: entryId, format, episodes, title }: FranchiseNode, isPrequel: boolean) => {
      if (type !== 'ANIME' || format === 'MUSIC' || entryId === id) return;
      entries.set(entryId, { id: entryId, format, episodes, title, isPrequel: isPrequel || Boolean(entries.get(entryId)?.isPrequel) });
    };
    for (const { relationType, node } of Media.relations.edges) {
      const isPrequel = relationType === 'PREQUEL';
      add(node, isPrequel);
      for (const further of node.relations.edges) add(further.node, isPrequel && further.relationType === 'PREQUEL');
    }
    return [...entries.values()];
  });
}

export interface FollowingEntry {
  name: string;
  avatar: string;
  status: MediaListStatus;
  progress: number;
  score: number;
}

const followingQuery = `
  query ($mediaId: Int, $page: Int) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      mediaList(mediaId: $mediaId, isFollowing: true, sort: UPDATED_TIME_DESC) {
        status
        progress
        score(format: POINT_100)
        user { name avatar { medium } }
      }
    }
  }
`;

const maxFollowingPages = 4;

/** Followed users' entries for a media, scores normalized to 0–100. */
export function fetchFollowing(mediaId: number): Promise<FollowingEntry[]> {
  return cached(`following:${mediaId}`, 10 * minuteMs, async () => {
    // <-- Clé par pseudo : une personne mise à jour pendant le chargement peut glisser d'une page à l'autre -->
    const following = new Map<string, FollowingEntry>();
    for (let page = 1; page <= maxFollowingPages; page++) {
      const { Page } = await gql<{
        Page: {
          pageInfo: { hasNextPage: boolean };
          mediaList: { status: MediaListStatus; progress: number; score: number; user: { name: string; avatar: { medium: string } } }[];
        };
      }>(followingQuery, { mediaId, page });
      for (const { status, progress, score, user } of Page.mediaList) {
        following.set(user.name, { name: user.name, avatar: user.avatar.medium, status, progress, score });
      }
      if (!Page.pageInfo.hasNextPage) break;
    }
    return [...following.values()];
  });
}

const toggleFavouriteMutation = `
  mutation ($animeId: Int, $mangaId: Int) { ToggleFavourite(animeId: $animeId, mangaId: $mangaId) { anime { pageInfo { total } } } }
`;

export async function toggleMediaFavourite(id: number, type: MediaType): Promise<void> {
  await gql(toggleFavouriteMutation, type === 'ANIME' ? { animeId: id } : { mangaId: id });
  invalidate(`media:${id}`);
}

const summariesQuery = `
  query ($ids: [Int]) {
    Page(perPage: 50) { media(id_in: $ids) { ${mediaSummaryFields} } }
  }
`;

/** Summaries of these media, one request per 50. */
export async function fetchMediaSummaries(ids: number[]): Promise<MediaSummary[]> {
  const summaries: MediaSummary[] = [];
  for (let start = 0; start < ids.length; start += 50) {
    const { Page } = await gql<{ Page: { media: MediaSummary[] } }>(summariesQuery, { ids: ids.slice(start, start + 50) });
    summaries.push(...Page.media);
  }
  return summaries;
}

const airingCacheMinutes = 15;
const airingChunk = 50;
const maxAiredPages = 6;

/** What AniList announces for one media; its schedule stops at the dates it knows. */
export interface MediaAiringPlan {
  id: number;
  startDate: FuzzyDate;
  airingSchedule: { nodes: AiringEpisode[] };
}

const airingPlansQuery = `
  query ($ids: [Int]) {
    Page(perPage: 50) {
      media(id_in: $ids) {
        id
        startDate { year month day }
        airingSchedule(perPage: 25, notYetAired: true) { nodes { episode airingAt } }
      }
    }
  }
`;

/** Upcoming episodes of many media, one request per 50 of them. */
export function fetchAiringPlans(ids: number[]): Promise<MediaAiringPlan[]> {
  return cached(`airingPlans:${ids.join(',')}`, airingCacheMinutes * minuteMs, async () => {
    const plans: MediaAiringPlan[] = [];
    for (let start = 0; start < ids.length; start += airingChunk) {
      const { Page } = await gql<{ Page: { media: MediaAiringPlan[] } }>(airingPlansQuery, { ids: ids.slice(start, start + airingChunk) });
      plans.push(...Page.media);
    }
    return plans;
  });
}

export interface AiredEpisode extends AiringEpisode {
  mediaId: number;
}

const airedEpisodesQuery = `
  query ($ids: [Int], $fromSeconds: Int, $toSeconds: Int, $episode: Int, $page: Int) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage currentPage }
      airingSchedules(mediaId_in: $ids, episode: $episode, airingAt_greater: $fromSeconds, airingAt_lesser: $toSeconds, sort: TIME) {
        mediaId
        episode
        airingAt
      }
    }
  }
`;

/**
 * Episodes of these media aired since `fromSeconds` (Unix seconds), optionally a single episode number.
 * `Media.airingSchedule` can't be filtered by date, which is why this one is a separate paged query.
 */
export function fetchAiredEpisodes(ids: number[], fromSeconds: number, episode?: number): Promise<AiredEpisode[]> {
  if (!ids.length) return Promise.resolve([]);
  return cached(`airedEpisodes:${fromSeconds}:${episode ?? 'all'}:${ids.join(',')}`, airingCacheMinutes * minuteMs, async () => {
    const toSeconds = Math.floor(Date.now() / 1000);
    const aired: AiredEpisode[] = [];
    for (let page = 1; page <= maxAiredPages; page++) {
      // <-- `episode: null` renvoie zéro ligne chez AniList : sans filtre, la variable doit être absente -->
      const variables = { ids, fromSeconds, toSeconds, page, ...(episode !== undefined && { episode }) };
      const { Page } = await gql<{ Page: { pageInfo: PageInfo; airingSchedules: AiredEpisode[] } }>(airedEpisodesQuery, variables);
      aired.push(...Page.airingSchedules);
      if (!Page.pageInfo.hasNextPage) break;
    }
    return aired;
  });
}

const titleSearchQuery = `
  query ($search: String, $type: MediaType) {
    Page(perPage: 8) { media(search: $search, type: $type) { ${mediaSummaryFields} } }
  }
`;

/** Throttled title search for background matching. */
export async function searchMediaByTitle(search: string, type: MediaType = 'ANIME'): Promise<MediaSummary[]> {
  const { Page } = await gqlBackground<{ Page: { media: MediaSummary[] } }>(titleSearchQuery, { search, type });
  return Page.media;
}

/** Immediate title search for interactive pickers. */
export async function quickSearchMedia(search: string, type: MediaType = 'ANIME'): Promise<MediaSummary[]> {
  const { Page } = await gql<{ Page: { media: MediaSummary[] } }>(titleSearchQuery, { search, type });
  return Page.media;
}

/** The media's anilist.co page; the in-app path does not say whether it is an anime or a manga. */
export function fetchMediaSiteUrl(id: number): Promise<string> {
  return cached(`siteUrl:${id}`, 60 * minuteMs, async () => {
    const { Media } = await gql<{ Media: { siteUrl: string } }>('query ($id: Int) { Media(id: $id) { siteUrl } }', { id });
    return Media.siteUrl;
  });
}

const durationsQuery = `
  query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { id duration } } }
`;

/** Episode length in minutes for each media; null when AniList doesn't know it. */
export function fetchEpisodeDurations(ids: number[]): Promise<Map<number, number | null>> {
  const sortedIds = [...ids].sort((a, b) => a - b);
  return cached(`durations:${sortedIds.join(',')}`, 30 * minuteMs, async () => {
    const durations = new Map<number, number | null>();
    for (let start = 0; start < sortedIds.length; start += 50) {
      const { Page } = await gql<{ Page: { media: { id: number; duration: number | null }[] } }>(durationsQuery, { ids: sortedIds.slice(start, start + 50) });
      for (const media of Page.media) durations.set(media.id, media.duration);
    }
    return durations;
  });
}
