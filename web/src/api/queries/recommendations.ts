import type { ComparisonEntry } from '../types';
import { cached, minuteMs } from '../cache';
import { gql } from '../client';
import { mediaSummaryFields } from './fragments';

/** A media that could be recommended, with what is needed to judge it. */
export type RecommendationCandidate = ComparisonEntry['media'] & {
  relations: { edges: { relationType: string; node: { id: number; type: string } }[] };
};

/** One AniList search for candidates: a page of the media carrying one genre or one strong tag. */
export interface CandidateSearch {
  kind: 'genre' | 'tag';
  name: string;
  sort: 'SCORE_DESC' | 'POPULARITY_DESC';
}

// <-- AniList accepte plusieurs pages par requête, mais les décompte une à une de sa limite par minute : on en demande peu -->
const pagesPerRequest = 5;
const perPage = 50;

const candidateFields = `${mediaSummaryFields} genres popularity tags { name rank isMediaSpoiler } relations { edges { relationType node { id type } } }`;

interface PageRequest {
  /** The GraphQL arguments of `media(…)`, reading the variable named in `variable`. */
  filter: (variable: string) => string;
  variableType: string;
  value: unknown;
}

async function fetchPages(requests: PageRequest[]): Promise<RecommendationCandidate[]> {
  const candidates: RecommendationCandidate[] = [];
  for (let start = 0; start < requests.length; start += pagesPerRequest) {
    const chunk = requests.slice(start, start + pagesPerRequest);
    const declarations = chunk.map((request, index) => `$v${index}: ${request.variableType}`).join(', ');
    const pages = chunk.map(
      (request, index) => `p${index}: Page(perPage: ${perPage}) { media(type: ANIME, isAdult: false, ${request.filter(`$v${index}`)}) { ${candidateFields} } }`,
    );
    const variables = Object.fromEntries(chunk.map((request, index) => [`v${index}`, request.value]));
    const data = await gql<Record<string, { media: RecommendationCandidate[] }>>(`query (${declarations}) { ${pages.join('\n')} }`, variables);
    candidates.push(...Object.values(data).flatMap((page) => page.media));
  }
  return candidates;
}

const searchRequest = (search: CandidateSearch, minimumTagRank: number): PageRequest => ({
  filter: (variable) => {
    const feature = search.kind === 'genre' ? `genre_in: ${variable}` : `tag_in: ${variable}, minimumTagRank: ${minimumTagRank}`;
    return `${feature}, onList: false, sort: [${search.sort}]`;
  },
  variableType: '[String]',
  value: [search.name],
});

const topRatedQuery = `
  query ($page: Int) {
    Page(page: $page, perPage: ${perPage}) {
      media(type: ANIME, isAdult: false, onList: false, sort: [SCORE_DESC, ID]) { ${candidateFields} }
    }
  }
`;

// <-- AniList écarte lui-même la liste : la réserve garde sa taille quel que soit le nombre d'anime vus, sans dépasser la limite de 5 000 résultats d'AniList -->
const topRatedPoolSize = 3000;
export const topRatedPageCount = topRatedPoolSize / perPage;

/** One page, from 1 to `topRatedPageCount`, of the 3,000 best-rated anime off the viewer's list. */
export function fetchTopRatedUnlisted(page: number): Promise<RecommendationCandidate[]> {
  return cached(`topRatedUnlisted:${page}`, 5 * minuteMs, async () => {
    const { Page } = await gql<{ Page: { media: RecommendationCandidate[] } }>(topRatedQuery, { page });
    return Page.media;
  });
}

/**
 * Media off the viewer's list found by `searches`, plus the details of `listedIds` (50 per page).
 * A media can come back from several searches.
 */
export function fetchRecommendationCandidates(searches: CandidateSearch[], listedIds: number[], minimumTagRank: number): Promise<RecommendationCandidate[]> {
  const listedRequests: PageRequest[] = [];
  for (let start = 0; start < listedIds.length; start += perPage) {
    listedRequests.push({ filter: (variable) => `id_in: ${variable}`, variableType: '[Int]', value: listedIds.slice(start, start + perPage) });
  }
  return fetchPages([...searches.map((search) => searchRequest(search, minimumTagRank)), ...listedRequests]);
}
