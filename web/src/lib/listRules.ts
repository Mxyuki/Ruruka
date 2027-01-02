import type { ListEntry, ListEntryChanges, MediaFormat, MediaListStatus, MediaStatus, MediaSummary, MediaType } from '../api/types';
import { formatEnum, formatListStatus } from './format';

/**
 * What an entry needs to belong to an AniList custom list. Each condition accepts any of its values,
 * an empty one accepts everything, and an entry goes in every list whose conditions it all meets.
 */
export interface ListRule {
  type: MediaType;
  listName: string;
  statuses: MediaListStatus[];
  /** Where the release stands: airing, finished, not out yet… */
  mediaStatuses: MediaStatus[];
  formats: MediaFormat[];
  genres: string[];
}

/** What happens to AniList's own status lists for a filed entry: left alone, replaced by the custom lists, or kept beside them. */
export type StatusListDisplay = 'keep' | 'hide' | 'show';

/** Where an entry is filed: its custom lists, and whether AniList hides it from its status list. */
export interface Filing {
  customLists: string[];
  isHidden: boolean;
}

type FiledMedia = Pick<MediaSummary, 'format' | 'status' | 'genres'>;

/** An entry out of place: the lists it should leave and join, and whether its status list should hide or show it. */
export interface FilingIssue {
  entry: ListEntry;
  leaves: string[];
  joins: string[];
  visibility: 'hide' | 'show' | null;
}

/** Longest name offered for a new custom list, under AniList's own limit. */
export const maxListNameLength = 40;

export const enabledListNames = (entry: Pick<ListEntry, 'customLists'> | undefined): string[] =>
  entry?.customLists?.filter((list) => list.enabled).map((list) => list.name) ?? [];

export const hasConditions = (rule: ListRule) => [rule.statuses, rule.mediaStatuses, rule.formats, rule.genres].some((condition) => condition.length > 0);

const accepts = <T>(condition: T[], value: T | null) => !condition.length || (value !== null && condition.includes(value));

export function matchesRule(rule: ListRule, media: FiledMedia, status: MediaListStatus): boolean {
  return (
    accepts(rule.statuses, status) &&
    accepts(rule.mediaStatuses, media.status) &&
    accepts(rule.formats, media.format) &&
    (!rule.genres.length || rule.genres.some((genre) => media.genres.includes(genre)))
  );
}

/** Where the rules put an entry. Lists without a rule are never touched. */
export function filingFor(media: FiledMedia, status: MediaListStatus, current: Filing, rules: ListRule[], display: StatusListDisplay): Filing {
  const ruledNames = new Set(rules.map((rule) => rule.listName));
  const matchedNames = rules.filter((rule) => matchesRule(rule, media, status)).map((rule) => rule.listName);
  const customLists = [...current.customLists.filter((name) => !ruledNames.has(name)), ...matchedNames];
  return { customLists, isHidden: isHiddenFor(display, current.isHidden, customLists.length > 0, matchedNames.length > 0) };
}

// <-- Caché des listes de statut et dans aucune liste perso, un dossier disparaîtrait d'AniList : il redevient toujours visible -->
function isHiddenFor(display: StatusListDisplay, isHidden: boolean, hasCustomList: boolean, hasMatch: boolean): boolean {
  if (!hasCustomList || display === 'show') return false;
  return display === 'hide' ? hasMatch : isHidden;
}

/** The save that takes an entry from one filing to another; empty when nothing moves. */
export function filingChanges(current: Filing, wanted: Filing): Pick<ListEntryChanges, 'customLists' | 'hiddenFromStatusLists'> {
  const hasSameLists = current.customLists.length === wanted.customLists.length && wanted.customLists.every((name) => current.customLists.includes(name));
  return {
    ...(!hasSameLists && { customLists: wanted.customLists }),
    ...(current.isHidden !== wanted.isHidden && { hiddenFromStatusLists: wanted.isHidden }),
  };
}

export const currentFiling = (entry: ListEntry | undefined): Filing => ({ customLists: enabledListNames(entry), isHidden: entry?.hiddenFromStatusLists ?? false });

/** What is out of place on an entry, or null when it is where the rules want it. */
export function filingIssueOf(entry: ListEntry, rules: ListRule[], display: StatusListDisplay): FilingIssue | null {
  const current = currentFiling(entry);
  const wanted = filingFor(entry.media, entry.status, current, rules, display);
  const leaves = current.customLists.filter((name) => !wanted.customLists.includes(name));
  const joins = wanted.customLists.filter((name) => !current.customLists.includes(name));
  const visibility = current.isHidden === wanted.isHidden ? null : wanted.isHidden ? 'hide' : 'show';
  return leaves.length || joins.length || visibility ? { entry, leaves, joins, visibility } : null;
}

/** A rule in one line: « En cours ou Je revois · En diffusion · TV ». */
export function describeRule(rule: ListRule): string {
  const conditions = [
    rule.statuses.map((status) => formatListStatus(status, rule.type)),
    rule.mediaStatuses.map(formatEnum),
    rule.formats.map(formatEnum),
    rule.genres,
  ];
  return conditions
    .filter((labels) => labels.length)
    .map((labels) => labels.join(' ou '))
    .join(' · ');
}
