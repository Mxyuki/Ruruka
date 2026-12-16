import { describePage, describeSong, type PlayingSong } from '../lib/discordBrowsing';
import { invoke, type BrowsingActivity } from '../lib/bridge';
import { router } from '../lib/router.svelte';
import { defaultTitleFor } from '../lib/routes';
import { session } from './session.svelte';
import { toasts } from './toasts.svelte';

/**
 * Tells the host what the person looks at in Ruruka (the shown tab, or a song playing), when the setting is on.
 * The host shows it only while the window is used, and an episode or a session always comes first.
 */
class DiscordBrowsing {
  private song = $state<PlayingSong | null>(null);
  private lastSent = 'null';

  init(): void {
    $effect.root(() => {
      $effect(() => this.send(this.current()));
    });
  }

  listen(song: PlayingSong): void {
    this.song = song;
  }

  /** Stops showing a song; `mediaId` lets a page that closes only clear its own. */
  stopListening(mediaId?: number): void {
    if (mediaId === undefined || this.song?.mediaId === mediaId) this.song = null;
  }

  private current(): BrowsingActivity | null {
    if (!session.settings?.isBrowsingShownOnDiscord) return null;
    if (this.song) return describeSong(this.song);
    const entry = router.activeTab.current;
    return describePage({ path: entry.path, title: entry.title ?? defaultTitleFor(entry.path), imageUrl: entry.imageUrl });
  }

  // <-- Seul un changement part vers l'hôte : changer d'onglet sur la même page ne réécrit rien -->
  private send(activity: BrowsingActivity | null): void {
    const text = JSON.stringify(activity);
    if (text === this.lastSent) return;
    this.lastSent = text;
    invoke('discord.setBrowsing', { activity }).catch((error: unknown) => toasts.error(error, 'Impossible de mettre à jour ton activité Discord'));
  }
}

export const discordBrowsing = new DiscordBrowsing();
