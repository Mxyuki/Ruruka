import { AniListError } from '../../api/client';
import { fetchListStatuses } from '../../api/queries/list';
import type { BrowseMedia } from '../../api/queries/search';
import type { MediaListStatus, MediaType } from '../../api/types';
import type { ListChoice } from '../../lib/filterPicks';
import { toasts } from '../../state/toasts.svelte';

/** A friend added to Explorer's filter; `statuses` is null while their list loads. */
export interface FriendList {
  name: string;
  avatarUrl: string | null;
  statuses: Map<number, MediaListStatus> | null;
  /** AniList knows no one by that name, or keeps the list private. */
  isUnavailable: boolean;
}

/** What friends may have done with an anime for it to stay: planned it, or never added it. */
export const defaultFriendChoices: ListChoice[] = ['PLANNING', 'NONE'];

const sameName = (first: string, second: string) => first.toLowerCase() === second.toLowerCase();

/**
 * Explorer's « séance entre amis » filter: keeps only media every chosen friend has in one of
 * `choices`, to find something nobody has seen yet. Each list costs one light request.
 */
export class FriendLists {
  friends = $state<FriendList[]>([]);
  choices = $state<ListChoice[]>(defaultFriendChoices);
  private type: MediaType = 'ANIME';

  constructor(names: string[], choices: ListChoice[]) {
    this.friends = names.map((name) => ({ name, avatarUrl: null, statuses: null, isUnavailable: false }));
    if (choices.length) this.choices = choices;
  }

  get names(): string[] {
    return this.friends.map((friend) => friend.name);
  }

  get isLoading(): boolean {
    return this.friends.some((friend) => !friend.statuses && !friend.isUnavailable);
  }

  /** Loads every list for `type` (anime or manga); lists read in the last minutes come from the cache. */
  load(type: MediaType): void {
    this.type = type;
    this.friends = this.friends.map((friend) => ({ ...friend, statuses: null, isUnavailable: false }));
    for (const friend of this.friends) void this.loadOne(friend.name, type);
  }

  add(name: string): void {
    const trimmed = name.trim();
    if (!trimmed || this.friends.some((friend) => sameName(friend.name, trimmed))) return;
    this.friends = [...this.friends, { name: trimmed, avatarUrl: null, statuses: null, isUnavailable: false }];
    void this.loadOne(trimmed, this.type);
  }

  remove(name: string): void {
    this.friends = this.friends.filter((friend) => !sameName(friend.name, name));
  }

  toggleChoice(choice: ListChoice): void {
    this.choices = this.choices.includes(choice) ? this.choices.filter((chosen) => chosen !== choice) : [...this.choices, choice];
  }

  /** The test Explorer applies to each result, or undefined when no friend list is ready. */
  keepTest(): ((media: BrowseMedia) => boolean) | undefined {
    const lists = this.friends.flatMap((friend) => (friend.statuses ? [friend.statuses] : []));
    if (!lists.length || !this.choices.length) return undefined;
    const allowed = new Set(this.choices);
    return (media) => lists.every((statuses) => allowed.has(statuses.get(media.id) ?? 'NONE'));
  }

  private async loadOne(name: string, type: MediaType): Promise<void> {
    const update = (changes: Partial<FriendList>) => {
      if (type !== this.type) return;
      this.friends = this.friends.map((friend) => (sameName(friend.name, name) ? { ...friend, ...changes } : friend));
    };
    try {
      const list = await fetchListStatuses(name, type);
      update({ name: list.user.name, avatarUrl: list.user.avatar.medium, statuses: list.statuses });
    } catch (error) {
      update({ isUnavailable: true });
      // <-- Un pseudo inconnu ou une liste privée est signalé sur l'étiquette de l'ami ; le reste mérite une bulle -->
      if (!(error instanceof AniListError && error.status === 404)) toasts.error(error, `Impossible de lire la liste de ${name}`);
    }
  }
}
