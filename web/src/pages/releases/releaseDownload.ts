import type { MediaDetails } from '../../api/queries/media';
import { invoke } from '../../lib/bridge';
import { folderNameFrom } from '../../lib/folderName';
import { library } from '../../state/library.svelte';
import { isSingleEpisode } from './releasePacks';
import { titleIn, type PlacedRelease } from './releaseTopic';

const magnetsOf = (releases: PlacedRelease[]) => releases.map(({ release }) => release.magnet);

/**
 * Hands releases to the torrent program. Single episodes go together into the anime's folder of the library, linked to it;
 * a batch brings its own. Returns the folder, or null when the program chooses.
 */
export async function downloadReleases(media: MediaDetails, releases: PlacedRelease[]): Promise<string | null> {
  const magnets = magnetsOf(releases);
  const [first] = releases;
  if (!first || !library.hasRoot || !releases.every(isSingleEpisode)) {
    await invoke('search.openMagnets', { magnets, folderName: null });
    return null;
  }

  // <-- Une autre saison ou un nom douteux va dans un dossier à son propre nom, que la bibliothèque reconnaîtra comme un autre -->
  const isOwnEpisode = first.isOnTopic && !first.isNumberedBySeason;
  const folderName = isOwnEpisode
    ? await library.folderForDownloads(media, first.episodeOffset)
    : folderNameFrom(titleIn(first.release)) || folderNameFrom(first.release.name);
  const isInFolder = await invoke('search.openMagnets', { magnets, folderName });
  if (!isInFolder) return null;
  if (isOwnEpisode) await library.linkAhead(folderName, media, first.episodeOffset);
  return folderName;
}

export const copyMagnets = (releases: PlacedRelease[]) => navigator.clipboard.writeText(magnetsOf(releases).join('\n'));
