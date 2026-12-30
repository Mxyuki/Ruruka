import type { MediaSummary } from '../api/types';
import { invoke, type ReleaseLanguage } from '../lib/bridge';
import { releasesPath } from '../lib/routes';
import { router } from '../lib/router.svelte';
import { defaultSearchTemplates, mangaSearchTemplate, searchUrlFor, searchUrls, type SearchKind, type SearchSubject } from '../lib/searchSite';
import { session } from './session.svelte';
import { toasts } from './toasts.svelte';

export type SearchedMedia = Pick<MediaSummary, 'id' | 'type' | 'title'> & { coverImage: { medium: string } };

export const searchTabLabel = (media: SearchedMedia, episode?: number) => ({
  title: `${episode === undefined ? 'Recherche' : `Ép. ${episode}`} · ${media.title.userPreferred}`,
  imageUrl: media.coverImage.medium,
});

class SiteSearch {
  /** The searches in use: the user's own, or the default ones. */
  templates = $derived<Record<SearchKind, string>>({
    anime: session.settings?.animeSearchTemplate || defaultSearchTemplates.anime,
    episode: session.settings?.episodeSearchTemplate || defaultSearchTemplates.episode,
  });

  /** The searches of an anime, or of one of its episodes, on the site from Settings; empty without a site. */
  urlsFor(subject: SearchSubject): string[] {
    if (!session.searchSite) return [];
    return searchUrls(session.searchSite, this.templateFor(subject), subject);
  }

  /** The one of those searches that looks for this subtitle language. */
  urlFor(subject: SearchSubject, language: ReleaseLanguage): string | undefined {
    return session.searchSite ? searchUrlFor(language, session.searchSite, this.templateFor(subject), subject) : undefined;
  }

  private templateFor({ episode }: SearchSubject): string {
    return episode === undefined ? this.templates.anime : this.templates.episode;
  }

  /** An anime's results are read in their own Ruruka tab; a manga's search opens the site in the browser. */
  async open(media: SearchedMedia, episode?: number): Promise<void> {
    if (!session.searchSite) return;
    if (media.type === 'ANIME') {
      router.showTab(releasesPath(media.id, episode), searchTabLabel(media, episode));
      return;
    }
    try {
      for (const url of searchUrls(session.searchSite, mangaSearchTemplate, media)) await invoke('shell.openUrl', { url });
    } catch (error) {
      toasts.error(error, 'Impossible d’ouvrir le site de recherche');
    }
  }
}

export const siteSearch = new SiteSearch();
