import { fetchReleases } from '../../api/searchSite';
import type { Release } from '../../lib/bridge';

export interface SearchProgress {
  /** Rank of the running search, from 1. */
  search: number;
  searchCount: number;
  pagesRead: number;
  /** 1 until the first page says how many there are. */
  pageCount: number;
}

/** Runs the searches of a template one after the other; what is already read shows up at each page. */
export class ReleaseSearch {
  releases = $state.raw<Release[]>([]);
  /** Null once every search is done, or has failed. */
  progress = $state.raw<SearchProgress | null>(null);
  error = $state<string | null>(null);
  private isStopped = false;

  async run(urls: string[], titles: string[]): Promise<void> {
    this.releases = [];
    this.error = null;
    try {
      for (const [index, url] of urls.entries()) {
        if (this.isStopped) return;
        const search = { search: index + 1, searchCount: urls.length };
        this.progress = { ...search, pagesRead: 0, pageCount: 1 };
        const found = await fetchReleases(url, titles, ({ releases, pagesRead, pageCount }) => {
          this.progress = { ...search, pagesRead, pageCount };
          this.add(releases);
        });
        this.add(found);
      }
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.progress = null;
    }
  }

  /** The search under way ends and stays in memory; the next ones don't start. */
  stop(): void {
    this.isStopped = true;
  }

  // <-- Une sortie multi-sous-titres revient dans plusieurs recherches : sa page sur le site l'identifie -->
  private add(found: Release[]): void {
    this.releases = [...new Map([...this.releases, ...found].map((release) => [release.pageUrl, release])).values()];
  }
}
