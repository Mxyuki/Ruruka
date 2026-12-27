import { asPeerSignal, maxLaneCount, openHostLink, openViewerLink, type ChunkRequest, type PeerLink, type ViewerLink } from '../api/streamPeer';
import { deliverStreamChunk, invoke, on, readSharedChunk } from '../lib/bridge';
import { groupWatchPath } from '../lib/routes';
import { isRangeAllowed } from '../lib/streamWindow';
import { groupWatch, hostPeerId, type StreamSignal } from './groupWatch.svelte';
import { playback } from './playback.svelte';
import { toasts } from './toasts.svelte';

/** A dropped link is asked for again at this pace, while the player keeps waiting for its bytes. */
const relinkDelayMs = 10_000;
const maxRelinkAttempts = 12;
/** Before anything played, a refused direct connection is most likely definitive: one more try is enough. */
const maxFirstLinkAttempts = 1;
const reportedFailureCount = 20;

export type ViewerStatus = 'waiting' | 'connecting' | 'connected';

/** Host side: a friend asking for the stream, or receiving it. */
export interface StreamViewer {
  friendId: string;
  name: string;
  status: ViewerStatus;
}

/** Friend side: where this PC stands with the host's stream. */
export type StreamLinkStatus = 'idle' | ViewerStatus;

/**
 * The stream of a group watch. The host validates each friend, then a direct WebRTC link carries
 * the file bytes the friend's player reads. The relay only carries the setup, sealed with the code.
 */
class WatchStream {
  /** Host side: the friends asking for the stream or receiving it. */
  viewers = $state<StreamViewer[]>([]);
  /** Friend side. */
  linkStatus = $state<StreamLinkStatus>('idle');

  private hostLinks = new Map<string, PeerLink>();
  private viewerLink: ViewerLink | null = null;
  private fileKey: string | null = null;
  /** Friend side: the last file asked for alone, so leaving the stream or closing the player doesn't ask again. */
  private autoRequestedFileKey: string | null = null;
  private chunkFailureCount = 0;
  private relinkAttempt = 0;
  private relinkTimer: ReturnType<typeof setTimeout> | null = null;

  init(): void {
    groupWatch.connectStream({
      onSignal: (signal) => this.handleSignal(signal),
      onHostEpisodeStarted: () => void this.shareCurrentFile(),
      onRemoteChanged: () => {
        this.requestIfAllowed();
        void this.playRemoteFile();
      },
      onRemoteStopped: () => this.endRemoteFile(),
      onSessionClosed: () => this.stopAll(),
    });
    on('stream.chunkNeeded', (request) => void this.fetchChunk(request));
    on('player.closed', () => {
      if (this.linkStatus !== 'idle' && this.fileKey) this.leaveStream();
    });
  }

  /** Host side: switches the session to the stream, starting with the episode playing now. */
  async startSharing(): Promise<void> {
    groupWatch.setMode('stream');
    await this.shareCurrentFile();
  }

  /** Host side: returns to another mode and cuts every friend off the stream. */
  stopSharing(): void {
    for (const friendId of this.hostLinks.keys()) this.dropViewer(friendId);
    this.viewers = [];
    this.fileKey = null;
    invoke('stream.stopSharing').catch((error: unknown) => toasts.error(error, 'Impossible d’arrêter le partage'));
  }

  /**
   * Host side: lets a friend into the stream from now on, before anything plays if need be, or takes it back.
   * A waiting friend is let in at once; a friend taken off loses the stream.
   */
  allow(friendId: string, isAllowed: boolean): void {
    groupWatch.setStreamAllowed(friendId, isAllowed);
    const viewer = this.viewers.find((candidate) => candidate.friendId === friendId);
    if (isAllowed && viewer?.status === 'waiting') this.admit(friendId);
    if (!isAllowed && viewer) this.dropViewer(friendId);
  }

  private admit(friendId: string): void {
    this.setViewerStatus(friendId, 'connecting');
    const link: PeerLink = openHostLink({
      onSignal: (signal) => groupWatch.sendSignal({ type: 'peer', to: friendId, signal }),
      onConnected: () => this.setViewerStatus(friendId, 'connected'),
      onClosed: () => {
        if (this.hostLinks.get(friendId) === link) this.forgetViewer(friendId);
      },
      readChunk: (request) => this.readChunk(friendId, request),
    });
    this.hostLinks.set(friendId, link);
    groupWatch.sendSignal({ type: 'admit', to: friendId, signal: { laneCount: maxLaneCount } });
  }

  private dropViewer(friendId: string): void {
    groupWatch.sendSignal({ type: 'refuse', to: friendId, signal: null });
    this.hostLinks.get(friendId)?.close();
    this.forgetViewer(friendId);
  }

  /** Friend side: asks the host for the stream. */
  requestStream(): void {
    this.linkStatus = 'waiting';
    groupWatch.sendSignal({ type: 'request', to: hostPeerId, signal: null });
  }

  /** Friend side: leaves the stream; the host's episode goes on. */
  leaveStream(): void {
    const link = this.viewerLink;
    this.viewerLink = null;
    this.stopRelinking();
    this.linkStatus = 'idle';
    this.fileKey = null;
    link?.close();
    groupWatch.stopFollowingHost();
    invoke('stream.closeViewer').catch((error: unknown) => toasts.error(error, 'Impossible de fermer le flux'));
  }

  private handleSignal(message: StreamSignal): void {
    switch (message.type) {
      case 'request':
        this.handleViewerRequest(message);
        break;
      case 'admit':
        this.connectToHost(laneCountOf(message.signal));
        break;
      case 'refuse':
        this.handleRefusal();
        break;
      case 'peer':
        this.handlePeerSignal(message);
        break;
    }
  }

  // <-- Un ami à qui l'hôte a ouvert le flux entre sans attendre de clic -->
  private handleViewerRequest({ from, name }: StreamSignal): void {
    if (groupWatch.role !== 'hosting' || groupWatch.mode !== 'stream') return;
    const known = this.viewers.find((viewer) => viewer.friendId === from);
    // <-- Il redemande : son lien est tombé chez lui avant qu'on ne le voie ici, on lui en ouvre un neuf -->
    if (known && known.status !== 'waiting') {
      const oldLink = this.hostLinks.get(from);
      this.hostLinks.delete(from);
      oldLink?.close();
      this.admit(from);
      return;
    }
    if (known) return;
    this.viewers = [...this.viewers, { friendId: from, name, status: 'waiting' }];
    if (groupWatch.isStreamAllowed(from)) this.admit(from);
    else toasts.show(`${name} demande à voir le flux.`, 'info', undefined, groupWatchPath);
  }

  // <-- Ami : l'hôte lui a ouvert le flux, il le demande seul une fois par fichier, sauf si son propre lecteur joue déjà -->
  private requestIfAllowed(): void {
    const remote = groupWatch.remote;
    const fileKey = remote?.stream?.fileKey;
    if (!fileKey || remote.mode !== 'stream' || !groupWatch.hasStreamAccess) return;
    if (this.linkStatus !== 'idle' || groupWatch.following !== 'none' || fileKey === this.autoRequestedFileKey) return;
    if (playback.nowPlaying && !playback.nowPlaying.isRemote) return;
    this.autoRequestedFileKey = fileKey;
    this.requestStream();
  }

  private handleRefusal(): void {
    if (this.linkStatus === 'idle') return;
    toasts.show('L’hôte n’a pas ouvert le flux pour toi.', 'info');
    this.leaveStream();
  }

  private handlePeerSignal(message: StreamSignal): void {
    const signal = asPeerSignal(message.signal);
    if (!signal) return;
    const link = groupWatch.role === 'hosting' ? this.hostLinks.get(message.from) : this.viewerLink;
    link?.handleSignal(signal);
  }

  private connectToHost(laneCount: number): void {
    if (this.linkStatus !== 'waiting') return;
    this.linkStatus = 'connecting';
    const link: ViewerLink = openViewerLink(
      {
        onSignal: (signal) => groupWatch.sendSignal({ type: 'peer', to: hostPeerId, signal }),
        onConnected: () => void this.handleConnected(),
        onClosed: () => {
          if (this.viewerLink === link) this.handleLinkLost();
        },
      },
      laneCount,
    );
    this.viewerLink = link;
  }

  private async handleConnected(): Promise<void> {
    this.stopRelinking();
    this.linkStatus = 'connected';
    await this.playRemoteFile();
  }

  // <-- Le lien se redemande tout seul ; pendant ce temps, mpv garde son avance et attend la suite -->
  private relink(): void {
    this.relinkAttempt++;
    this.linkStatus = 'waiting';
    groupWatch.sendSignal({ type: 'request', to: hostPeerId, signal: null });
    this.relinkTimer = setTimeout(() => {
      if (this.linkStatus === 'waiting') this.handleLinkLost();
    }, relinkDelayMs);
  }

  private stopRelinking(): void {
    if (this.relinkTimer) clearTimeout(this.relinkTimer);
    this.relinkTimer = null;
    this.relinkAttempt = 0;
  }

  // <-- Ni la box de l'hôte ni celle de l'ami ne laissent passer la connexion directe, ou le lien vient de tomber -->
  private handleLinkLost(): void {
    if (this.linkStatus === 'idle') return;
    if (this.relinkTimer) clearTimeout(this.relinkTimer);
    this.viewerLink = null;
    const wasConnected = this.fileKey !== null;
    const maxAttempts = wasConnected ? maxRelinkAttempts : maxFirstLinkAttempts;
    if (groupWatch.remote?.mode === 'stream' && this.relinkAttempt < maxAttempts) {
      this.relink();
      return;
    }
    this.leaveStream();
    toasts.error(
      wasConnected
        ? 'Le lien direct avec l’hôte est coupé.'
        : 'Vos connexions refusent le lien direct : passez par le partage d’écran, ou essaie depuis un autre réseau.',
    );
  }

  private async playRemoteFile(): Promise<void> {
    const remote = groupWatch.remote;
    if (this.linkStatus !== 'connected' || !remote?.shared || !remote.stream) return;
    if (remote.stream.fileKey === this.fileKey) return;
    const { fileKey, fileSize, extension } = remote.stream;
    this.fileKey = fileKey;
    const isPlaying = await playback.playStream(remote.shared.media, remote.shared.episode, { fileSize, extension });
    if (isPlaying) groupWatch.startFollowing('stream');
  }

  // <-- L'hôte a fermé son lecteur : mpv finit ce qu'il a reçu, et le lien reste prêt pour l'épisode suivant -->
  private endRemoteFile(): void {
    if (this.linkStatus === 'idle' || !this.fileKey) return;
    this.fileKey = null;
    invoke('stream.closeViewer').catch((error: unknown) => toasts.error(error, 'Impossible de fermer le flux'));
  }

  // <-- Ami : mpv lit des octets, on les demande à l'hôte et on les redonne au programme -->
  private async fetchChunk({ requestId, offset, length }: { requestId: string; offset: number; length: number }): Promise<void> {
    const link = this.viewerLink;
    const fileKey = this.fileKey;
    try {
      if (!link || !fileKey) throw new Error('Aucun flux en cours.');
      await deliverStreamChunk(requestId, await link.request(fileKey, offset, length));
      this.chunkFailureCount = 0;
    } catch (error) {
      await deliverStreamChunk(requestId, new ArrayBuffer(0)).catch(() => undefined);
      // <-- Le programme redemande chaque morceau raté : seule une panne qui dure mérite un message -->
      this.chunkFailureCount++;
      if (this.chunkFailureCount === reportedFailureCount) toasts.error(error, 'Le flux a du mal à arriver, on insiste');
    }
  }

  // <-- Hôte : seuls le fichier du moment et les passages proches de la lecture partent chez l'ami -->
  // Un ami autorisé à piloter saute avant que l'hôte n'ait bougé : la limite le couperait au milieu de son geste.
  private async readChunk(friendId: string, { fileKey, offset, length }: ChunkRequest): Promise<ArrayBuffer | null> {
    const shared = groupWatch.shared;
    const file = groupWatch.streamedFile;
    if (!shared || !file || fileKey !== file.fileKey) return null;
    const isAllowed = groupWatch.isController(friendId) || isRangeAllowed(offset, length, file.fileSize, shared);
    return isAllowed ? readSharedChunk(offset, length) : null;
  }

  private async shareCurrentFile(): Promise<void> {
    if (!groupWatch.shared) return;
    try {
      const file = await invoke('stream.share');
      this.fileKey = crypto.randomUUID();
      groupWatch.setStream({ ...file, fileKey: this.fileKey });
    } catch (error) {
      toasts.error(error, 'Impossible de partager cet épisode');
    }
  }

  private setViewerStatus(friendId: string, status: ViewerStatus): void {
    this.viewers = this.viewers.map((viewer) => (viewer.friendId === friendId ? { ...viewer, status } : viewer));
  }

  private forgetViewer(friendId: string): void {
    this.hostLinks.delete(friendId);
    this.viewers = this.viewers.filter((viewer) => viewer.friendId !== friendId);
  }

  private stopAll(): void {
    if (this.hostLinks.size || this.fileKey) this.stopSharing();
    if (this.linkStatus !== 'idle') this.leaveStream();
  }
}

const laneCountOf = (signal: unknown): number => {
  const asked = typeof signal === 'object' && signal !== null && 'laneCount' in signal ? signal.laneCount : 1;
  return typeof asked === 'number' && Number.isInteger(asked) ? Math.min(maxLaneCount, Math.max(1, asked)) : 1;
};

export const watchStream = new WatchStream();
