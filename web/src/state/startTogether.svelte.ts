import { invoke, on, type BridgeEvents } from '../lib/bridge';
import { groupWatch, type FriendBuffer } from './groupWatch.svelte';
import { toasts } from './toasts.svelte';

/** Past this wait the episode starts anyway: a friend in trouble must not hold everyone back. */
const maxWaitMs = 45_000;
/** A seek empties the buffer for a moment; only a longer gap stops everyone. */
const stallDelayMs = 1_500;
const resumeMessageSeconds = 2;

interface EpisodeId {
  mediaId: number;
  episode: number;
}

/**
 * Holds the host's episode on pause until the friends who play it too have loaded it, then starts it for
 * everyone. The same happens when a friend's stream runs dry. Pressing play on the host skips the wait.
 */
class StartTogether {
  isEnabled = $state(true);
  /** Host side: the friends still loading. */
  waitingIds = $state<string[]>([]);

  private followerIds = new Set<string>();
  private episode: EpisodeId | null = null;
  /** The host chose to go on, or waited long enough: this episode stops for nobody any more. */
  private isDismissed = false;
  private isHostPaused = false;
  private hasPaused = false;
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;

  /** Host side: the names of the friends still loading. */
  get waitingNames(): string {
    const names = groupWatch.friends.filter((friend) => this.waitingIds.includes(friend.friendId)).map((friend) => friend.name);
    return names.join(', ') || 'un ami';
  }

  init(): void {
    groupWatch.connectWait({
      onEpisodeStarted: (episode) => this.handleEpisodeStarted(episode),
      onOwnSyncPoint: ({ isPaused }) => this.handleHostPause(isPaused),
      onFriendBuffer: (buffer) => this.handleFriendBuffer(buffer),
      onFriendGone: (friendId) => this.forgetFollower(friendId),
      onSessionClosed: () => this.handleSessionClosed(),
    });
    on('player.buffer', (buffer) => this.reportOwnBuffer(buffer));
    on('player.closed', () => {
      this.clearStallTimer();
      this.clearWait();
    });
  }

  setEnabled(isEnabled: boolean): void {
    this.isEnabled = isEnabled;
    if (!isEnabled) this.resume();
  }

  /** Host side: starts without the friends still loading. */
  startAnyway(): void {
    this.isDismissed = true;
    this.resume();
  }

  // <-- Hôte : on attend ceux qui suivaient déjà, et ceux à qui le flux est ouvert, dont le Ruruka se branche tout seul -->
  private handleEpisodeStarted(episode: EpisodeId): void {
    this.clearWait();
    this.episode = episode;
    this.isDismissed = false;
    this.isHostPaused = false;
    const expected = groupWatch.friends
      .map((friend) => friend.friendId)
      .filter((id) => groupWatch.canReportBuffer(id))
      .filter((id) => this.followerIds.has(id) || (groupWatch.mode === 'stream' && groupWatch.isStreamAllowed(id)));
    this.waitFor(expected);
  }

  private waitFor(friendIds: string[]): void {
    if (!this.isEnabled || this.isDismissed || !friendIds.length) return;
    const isFirst = !this.waitingIds.length;
    this.waitingIds = [...new Set([...this.waitingIds, ...friendIds])];
    this.showMessage(`On attend ${this.waitingNames}…`, maxWaitMs / 1000);
    if (!isFirst) return;
    this.hasPaused = false;
    this.setHostPaused(true);
    this.waitTimer = setTimeout(() => {
      toasts.show(`${this.waitingNames} n’a pas fini de charger, on démarre quand même.`, 'info');
      this.startAnyway();
    }, maxWaitMs);
  }

  // <-- L'hôte relance lui-même pendant l'attente : il a décidé de ne plus attendre pour cet épisode -->
  private handleHostPause(isPaused: boolean): void {
    this.isHostPaused = isPaused;
    if (!this.waitingIds.length) return;
    if (isPaused) this.hasPaused = true;
    else if (this.hasPaused) this.startAnyway();
  }

  private handleFriendBuffer({ friendId, state, mediaId, episode }: FriendBuffer): void {
    if (state === 'stopped') {
      this.forgetFollower(friendId);
      return;
    }
    if (mediaId !== this.episode?.mediaId || episode !== this.episode?.episode) return;
    this.followerIds.add(friendId);
    if (state === 'ready') this.stopWaitingFor(friendId);
    // <-- Déjà en pause par choix de l'hôte : l'ami a le temps de charger, et rien ne doit relancer tout seul -->
    else if (!this.isHostPaused || this.waitingIds.length) this.waitFor([friendId]);
  }

  private forgetFollower(friendId: string): void {
    this.followerIds.delete(friendId);
    this.stopWaitingFor(friendId);
  }

  private stopWaitingFor(friendId: string): void {
    if (!this.waitingIds.includes(friendId)) return;
    if (this.waitingIds.length === 1) {
      this.resume();
      return;
    }
    this.waitingIds = this.waitingIds.filter((id) => id !== friendId);
    this.showMessage(`On attend ${this.waitingNames}…`, maxWaitMs / 1000);
  }

  private resume(): void {
    if (!this.waitingIds.length) return;
    this.clearWait();
    this.setHostPaused(false);
    this.showMessage('C’est parti !', resumeMessageSeconds);
  }

  private clearWait(): void {
    if (this.waitTimer) clearTimeout(this.waitTimer);
    this.waitTimer = null;
    this.waitingIds = [];
  }

  private handleSessionClosed(): void {
    this.clearStallTimer();
    this.resume();
    this.followerIds.clear();
    this.episode = null;
  }

  private setHostPaused(isPaused: boolean): void {
    invoke('player.applyControl', { positionSeconds: null, isPaused }).catch((error: unknown) => toasts.error(error, 'Impossible d’attendre tes amis'));
  }

  private showMessage(text: string, seconds: number): void {
    invoke('player.showMessage', { text, seconds }).catch((error: unknown) => toasts.error(error, 'Impossible d’afficher le message dans le lecteur'));
  }

  // <-- Ami : l'hôte apprend que ce lecteur est prêt, ou qu'il est à sec depuis un moment -->
  private reportOwnBuffer({ isReady, ...episode }: BridgeEvents['player.buffer']): void {
    this.clearStallTimer();
    if (isReady) {
      if (groupWatch.following !== 'none') groupWatch.reportBuffer('ready', episode);
      return;
    }
    this.stallTimer = setTimeout(() => {
      if (groupWatch.following !== 'none') groupWatch.reportBuffer('stalled', episode);
    }, stallDelayMs);
  }

  private clearStallTimer(): void {
    if (this.stallTimer) clearTimeout(this.stallTimer);
    this.stallTimer = null;
  }
}

export const startTogether = new StartTogether();
