import { invoke, type Release } from '../lib/bridge';
import { cached, invalidate, minuteMs } from './cache';

// <-- Garde-fou : un site qui annoncerait toujours une page de plus ne ferait pas tourner la recherche sans fin -->
const maxPages = 50;

interface SearchedPages {
  releases: Release[];
  pagesRead: number;
  pageCount: number;
}

function pageUrl(searchUrl: string, page: number): string {
  const url = new URL(searchUrl);
  if (page > 1) url.searchParams.set('p', String(page));
  return url.href;
}

/**
 * Every result of a search, read page after page; `onPage` receives what is known after each one.
 * A search already running or done in the last minutes is shared, without its `onPage` calls.
 */
export function fetchReleases(searchUrl: string, titles: string[], onPage: (pages: SearchedPages) => void): Promise<Release[]> {
  return cached(`releases:${searchUrl}`, 10 * minuteMs, async () => {
    const releases: Release[] = [];
    let pageCount = 1;
    for (let page = 1; page <= maxPages; page++) {
      const found = await invoke('search.getPage', { url: pageUrl(searchUrl, page), titles });
      releases.push(...found.releases);
      if (page === 1 && found.hasMore) pageCount = Math.ceil(found.resultCount / found.releases.length);
      onPage({ releases: [...releases], pagesRead: page, pageCount });
      if (!found.hasMore) break;
    }
    return releases;
  });
}

export const forgetReleases = () => invalidate('releases:');
