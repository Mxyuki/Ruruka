import type { MediaTitle } from '../api/types';
import type { ReleaseLanguage } from './bridge';

/** What a search looks for: a whole anime or manga, or a single episode of an anime. */
export interface SearchSubject {
  title: MediaTitle;
  episode?: number;
}

export type SearchKind = 'anime' | 'episode';

interface SearchTag {
  /** Written between angle brackets in a template: `<ROName>`. */
  name: string;
  meaning: string;
  valueFor: (subject: SearchSubject) => string;
}

// <-- Une recherche par ligne, toutes lancées : sous-titres français, multi-sous-titres, puis sorties traduites en anglais -->
const frenchSubtitles = '(vostfr|french|subfrench)';
export const defaultSearchTemplates: Record<SearchKind, string> = {
  anime: [`<AnyName> ${frenchSubtitles}`, '<AnyName> multi', '<AnyName> &c=1_2'].join('\n'),
  episode: [
    `<AnyName> ${frenchSubtitles} <AnyEpisode>`,
    '<AnyName> multi <AnyEpisode>',
    '<AnyName> <AnyEpisode> &c=1_2',
  ].join('\n'),
};
export const mangaSearchTemplate = '<AnyName> &c=3_1';

// <-- Filtre (f), catégorie (c) et tri (s, o) : le format courant des sites de torrents d'anime ; 1_0 couvre tous les anime, VOSTFR comprises.
// Un site ne montre que ses premiers résultats : triés par sources, les fichiers qu'on peut vraiment récupérer passent d'abord -->
const defaultOptions = { f: '0', c: '1_0', s: 'seeders', o: 'desc' };

const seasonPattern = /\b(\d+)(?:st|nd|rd|th) Season\b|\bSeason (\d+)\b/i;
const romanSeasonPattern = /\s(II|III|IV|V|VI)$/;
const romanSeasons = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const partPattern = /\b(?:Part|Cour) \d+\b/i;

/**
 * Search sites only match whole words, so "Arawareta!" misses releases named "Arawareta", and
 * "2nd Season", "Part 2" or "(2023)" rule out most releases.
 */
export function searchableName(name: string): string {
  return name
    .replace(seasonPattern, ' ')
    .replace(partPattern, ' ')
    .replace(/\(\d{4}\)/g, ' ')
    .trim()
    .replace(romanSeasonPattern, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const mainName = (title: MediaTitle) => title.romaji ?? title.userPreferred;

// <-- Le titre japonais reste à part : un site qui ignore ces caractères ne garderait que le « 2 » de « 第2期 » et trouverait n'importe quoi -->
function anyName(title: MediaTitle): string {
  const names = [mainName(title), title.english ?? ''].map(searchableName).filter(Boolean);
  const unique = [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];
  return `(${unique.map((name) => `(${name})`).join('|')})`;
}

/** The season a title names ("2nd Season", "Mob Psycho 100 II"), or null when it names none. */
export function seasonNamed(title: MediaTitle): number | null {
  const names = [title.romaji, title.english, title.userPreferred].filter((name): name is string => Boolean(name));
  const match = names.map((name) => name.match(seasonPattern)).find(Boolean);
  if (match) return Number(match[1] ?? match[2]);
  const numeral = names.map((name) => name.match(romanSeasonPattern)?.[1]).find(Boolean);
  return numeral ? romanSeasons.indexOf(numeral) + 1 : null;
}

const seasonOf = (title: MediaTitle) => seasonNamed(title) ?? 1;

const twoDigits = (value: number) => String(value).padStart(2, '0');

// <-- Un mot trouve aussi ceux qui commencent pareil : « 10 » ramènerait tous les « 1080p », « 26 » tous les « x264 » -->
const technicalNumbers = ['264', '265', '480', '540', '576', '720', '1080', '1280', '1920', '2160'];
const firstLongRunningEpisode = 100;

/**
 * Releases are named "Title - 03" or "Title S01E03"; long-running series also write the number alone ("Title_1150_"),
 * which is safe to search once it can't be mistaken for a resolution or a codec.
 */
function anyEpisode({ title, episode = 1 }: SearchSubject): string {
  const number = twoDigits(episode);
  const isTechnical = technicalNumbers.some((technical) => technical.startsWith(number));
  if (episode >= firstLongRunningEpisode && !isTechnical) return `"${number}"`;
  return `"- ${number}"|"S${twoDigits(seasonOf(title))}E${number}"`;
}

const nameTags: SearchTag[] = [
  { name: 'AnyName', meaning: 'titre romaji ou anglais', valueFor: ({ title }) => anyName(title) },
  { name: 'ROName', meaning: 'titre romaji', valueFor: ({ title }) => searchableName(mainName(title)) },
  { name: 'ENName', meaning: 'titre anglais', valueFor: ({ title }) => searchableName(title.english ?? mainName(title)) },
  { name: 'JPName', meaning: 'titre japonais', valueFor: ({ title }) => searchableName(title.native ?? mainName(title)) },
  { name: 'Season', meaning: 'saison (02)', valueFor: ({ title }) => twoDigits(seasonOf(title)) },
];

const episodeTags: SearchTag[] = [
  { name: 'Episode', meaning: 'épisode (05)', valueFor: ({ episode }) => twoDigits(episode ?? 1) },
  { name: 'AnyEpisode', meaning: 'épisode exact, « - 05 » ou « S02E05 »', valueFor: anyEpisode },
];

export const searchTags: Record<SearchKind, SearchTag[]> = { anime: nameTags, episode: [...nameTags, ...episodeTags] };

const tagPattern = /<(\w+)>/g;

const findTag = (kind: SearchKind, name: string) => searchTags[kind].find((tag) => tag.name.toLowerCase() === name.toLowerCase());

/** The tags of a template that Ruruka doesn't know, as they were written. */
export function unknownTags(template: string, kind: SearchKind): string[] {
  const unknown = [...template.matchAll(tagPattern)].filter(([, name = '']) => !findTag(kind, name)).map(([tag]) => tag);
  return [...new Set(unknown)];
}

/** The searches of a template, one per line, with the tags replaced; unknown tags stay as typed. */
export function fillTemplate(template: string, subject: SearchSubject): string[] {
  const kind = subject.episode === undefined ? 'anime' : 'episode';
  return template
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(tagPattern, (tag, name: string) => findTag(kind, name)?.valueFor(subject) ?? tag));
}

// <-- Ce qui, dans une ligne, vise une langue : ses mots, ou la catégorie du site où elle se range -->
const languageClues: Partial<Record<ReleaseLanguage, RegExp>> = {
  french: /\b(?:vostfr|vostf|vf|(?:sub)?french|français|fr)\b|&c=1_3\b/i,
  multi: /\bmulti/i,
  english: /\b(?:english|eng)\b|&c=1_2\b/i,
};
const excludedWords = /(?<=^|\s)-(?:\([^)]*\)|"[^"]*"|\S+)/g;

/** The line of a template that looks for one subtitle language, else its broadest one: the last that aims at none. */
function lineFor(language: ReleaseLanguage, template: string): string {
  const lines = template.split('\n').map((line) => line.trim()).filter(Boolean);
  const aimsAt = (line: string, clue?: RegExp) => clue?.test(line.replace(excludedWords, ' ')) ?? false;
  const ownLine = lines.find((line) => aimsAt(line, languageClues[language]));
  const openLine = lines.findLast((line) => !Object.values(languageClues).some((clue) => aimsAt(line, clue)));
  return ownLine ?? openLine ?? lines.at(-1) ?? '';
}

// <-- Les « &c=1_3 » en fin de ligne sont les options que le site met lui-même dans son adresse -->
function searchUrl(site: string, search: string): string {
  const [query = '', ...options] = search.split(/\s*&(?=[a-z]+=)/i);
  const parameters = new URLSearchParams(defaultOptions);
  for (const option of options) {
    const [name = '', value = ''] = option.split('=');
    parameters.set(name.toLowerCase(), value.trim());
  }
  parameters.set('q', query);
  return `${site}/?${parameters}`;
}

/** The links of a template's searches on the chosen site, in the order of its lines. */
export function searchUrls(site: string, template: string, subject: SearchSubject): string[] {
  return [...new Set(fillTemplate(template, subject).map((search) => searchUrl(site, search)))];
}

/** The link of the template's search that looks for one subtitle language. */
export function searchUrlFor(language: ReleaseLanguage, site: string, template: string, subject: SearchSubject): string | undefined {
  return searchUrls(site, lineFor(language, template), subject)[0];
}
