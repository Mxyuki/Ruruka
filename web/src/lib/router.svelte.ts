import { getContext, setContext, type Component } from 'svelte';
import { moveItem } from './reorder';

export type RouteParams = Record<string, string>;

export interface RouteDefinition {
  pattern: string;
  load: () => Promise<{ default: Component<{ params: RouteParams }> }>;
  /** The tab's label until the page names itself (an anime's title, a profile's name…). */
  title: (params: RouteParams) => string;
}

export interface RouteMatch {
  route: RouteDefinition;
  params: RouteParams;
}

const currentPath = () => decodeURI(location.hash.replace(/^#/, '')) || '/';

/** One page visited in a tab; `key` changes with each visit, so the same address seen twice gets a fresh page. */
export interface TabEntry {
  key: number;
  path: string;
  scrollTop: number;
  title: string | null;
  imageUrl: string | null;
}

let nextEntryKey = 1;
let nextTabId = 1;

const newEntry = (path: string): TabEntry => ({ key: nextEntryKey++, path, scrollTop: 0, title: null, imageUrl: null });

export class Tab {
  readonly id = nextTabId++;
  entries = $state<TabEntry[]>([]);
  index = $state(0);
  /** Rank of the last time the tab was shown or opened: the most recent ones stay loaded. */
  shownRank = $state(0);
  current: TabEntry = $derived(this.entries[this.index] ?? newEntry('/'));
  canGoBack = $derived(this.index > 0);
  canGoForward = $derived(this.index < this.entries.length - 1);
  /** The tab's scrolling box while it is loaded; the router reads it to remember where a page was. */
  scrollElement: HTMLElement | null = null;

  constructor(path: string) {
    this.entries.push(newEntry(path));
  }

  push(path: string): void {
    if (path === this.current.path) return;
    this.rememberScroll();
    this.entries.splice(this.index + 1, Infinity, newEntry(path));
    this.index = this.entries.length - 1;
  }

  move(step: -1 | 1): void {
    const target = this.index + step;
    if (target < 0 || target >= this.entries.length) return;
    this.rememberScroll();
    this.index = target;
  }

  rememberScroll(): void {
    if (this.scrollElement) this.current.scrollTop = this.scrollElement.scrollTop;
  }
}

class Router {
  tabs = $state<Tab[]>([]);
  private activeTabId = $state(0);
  activeTab: Tab = $derived(this.tabs.find((tab) => tab.id === this.activeTabId) ?? this.tabs[0]!);
  path = $derived(this.activeTab.current.path);
  canGoBack = $derived(this.activeTab.canGoBack);
  private shownCount = 0;

  constructor() {
    const first = new Tab(currentPath());
    this.tabs.push(first);
    this.activate(first.id);
    // <-- Un lien qui change l'adresse sans passer par navigate() s'ouvre quand même dans l'onglet actif -->
    window.addEventListener('hashchange', () => {
      const path = currentPath();
      if (path !== this.path) this.navigate(path);
    });
    // <-- Les boutons « précédent » et « suivant » de la souris, comme dans un navigateur -->
    window.addEventListener('mouseup', (event) => {
      if (event.button !== 3 && event.button !== 4) return;
      this.activeTab.move(event.button === 3 ? -1 : 1);
      this.syncAddress();
    });
  }

  navigate(path: string): void {
    this.activeTab.push(path);
    this.syncAddress();
  }

  back(): void {
    this.activeTab.move(-1);
    this.syncAddress();
  }

  /**
   * Opens `path` in a new tab at the end of the bar, behind the current one. It loads only once shown, so opening
   * many at once doesn't spend AniList's rate limit; `label` names it meanwhile (taken from the clicked link).
   */
  openTab(path: string, label?: TabLabel): Tab {
    const tab = new Tab(path);
    if (label) {
      tab.current.title = label.title;
      tab.current.imageUrl = label.imageUrl ?? null;
    }
    this.tabs.push(tab);
    return tab;
  }

  /** Shows `path` in front: in the tab already on it, else in a new one. */
  showTab(path: string, label: TabLabel): void {
    const tab = this.tabs.find((candidate) => candidate.current.path === path) ?? this.openTab(path, label);
    this.activate(tab.id);
  }

  activate(tabId: number): void {
    const tab = this.tabs.find((candidate) => candidate.id === tabId);
    if (!tab) return;
    tab.shownRank = ++this.shownCount;
    this.activeTabId = tabId;
    this.syncAddress();
  }

  /** Shows the next (1) or previous (-1) tab, wrapping around. */
  cycle(step: -1 | 1): void {
    const index = this.tabs.indexOf(this.activeTab);
    const next = this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    if (next) this.activate(next.id);
  }

  close(tabId: number): void {
    if (this.tabs.length < 2) return;
    const index = this.tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0) return;
    const wasActive = tabId === this.activeTabId;
    this.tabs.splice(index, 1);
    if (!wasActive) return;
    const neighbour = this.tabs[index] ?? this.tabs[index - 1];
    if (neighbour) this.activate(neighbour.id);
  }

  /** Puts the tab at `toIndex` in the bar, the others shifted; the shown tab stays shown. */
  move(tabId: number, toIndex: number): void {
    const fromIndex = this.tabs.findIndex((tab) => tab.id === tabId);
    if (fromIndex < 0 || fromIndex === toIndex) return;
    this.tabs = moveItem(this.tabs, fromIndex, toIndex);
  }

  /** Keeps only the leftmost tab. */
  closeOthers(): void {
    const first = this.tabs[0];
    if (!first) return;
    this.tabs.splice(1, Infinity);
    this.activate(first.id);
  }

  /** The leftmost tab, the shown one and the `recentCount` last shown stay mounted; the others free their memory. */
  loadedTabIds(recentCount: number): Set<number> {
    const shown = this.tabs.filter((tab) => tab.shownRank > 0);
    const recent = shown.sort((a, b) => b.shownRank - a.shownRank).slice(0, recentCount);
    return new Set([this.tabs[0]?.id ?? 0, this.activeTabId, ...recent.map((tab) => tab.id)]);
  }

  // <-- L'adresse suit l'onglet actif sans nouvelle entrée d'historique : chaque onglet tient le sien -->
  syncAddress(): void {
    const hash = `#${this.path}`;
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }
}

export const router = new Router();

export function navigate(path: string): void {
  router.navigate(path);
}

export function back(): void {
  router.back();
}

export function isActive(prefix: string): boolean {
  return prefix === '/' ? router.path === '/' : router.path.startsWith(prefix);
}

export function matchRoute(routes: RouteDefinition[], path: string): RouteMatch | null {
  const [pathname = '/'] = path.split('?');
  for (const route of routes) {
    const params = matchPattern(route.pattern, pathname);
    if (params) return { route, params };
  }
  return null;
}

function matchPattern(pattern: string, pathname: string): RouteParams | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;

  const params: RouteParams = {};
  for (const [index, part] of patternParts.entries()) {
    const value = pathParts[index] ?? '';
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return params;
}

/** What a page knows about the tab entry it is shown in, even while another tab is in front. */
interface TabPage {
  readonly path: string;
  /** False while another tab is in front: the page stays mounted but must not answer the keyboard. */
  readonly isShown: boolean;
  query(): URLSearchParams;
  /** Rewrites this entry's query without a new history entry, so "back" returns to this state. */
  replaceQuery(query: URLSearchParams): void;
  /** Where this page was scrolled when the user left it, for pages that restore it once their content is back. */
  savedScroll(): number;
  scrollTo(top: number): void;
  /** Names the tab after what the page shows, once `details` arrives. */
  describeWhenLoaded<T>(details: Promise<T>, describe: (value: T) => TabLabel): void;
}

export interface TabLabel {
  title: string;
  imageUrl?: string | null;
}

const tabPageKey = Symbol('tabPage');

/** Called by the tab's page holder during its setup. */
export function provideTabPage(tab: Tab, entry: TabEntry): void {
  const page: TabPage = {
    get path() {
      return entry.path;
    },
    get isShown() {
      return router.activeTab === tab;
    },
    query: () => new URLSearchParams(entry.path.split('?')[1] ?? ''),
    replaceQuery(query) {
      const [pathname = '/'] = entry.path.split('?');
      const search = query.toString();
      entry.path = `${pathname}${search ? `?${search}` : ''}`;
      if (router.activeTab === tab) router.syncAddress();
    },
    savedScroll: () => entry.scrollTop,
    scrollTo: (top) => tab.scrollElement?.scrollTo({ top }),
    // <-- Un chargement raté garde le nom par défaut : la page affiche déjà cette erreur -->
    describeWhenLoaded(details, describe) {
      details.then(
        (value) => {
          const { title, imageUrl = null } = describe(value);
          entry.title = title;
          entry.imageUrl = imageUrl;
        },
        () => undefined,
      );
    },
  };
  setContext(tabPageKey, page);
}

/** The tab entry of the page being set up; only callable during a page component's setup. */
export function currentTabPage(): TabPage {
  const page = getContext<TabPage | undefined>(tabPageKey);
  if (!page) throw new Error('Cette page n’est pas dans un onglet.');
  return page;
}
