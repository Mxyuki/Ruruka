import type { ListEntry, ListEntryChanges, MediaSummary, MediaType } from '../api/types';
import { currentFiling, filingChanges, filingFor, filingIssueOf, type FilingIssue, type ListRule, type StatusListDisplay } from '../lib/listRules';
import { session } from './session.svelte';

/** Why a rule files nothing: its list is gone from AniList, or it is the group watch list, filled by hand. */
export type RuleProblem = 'missingList' | 'groupWatchList';

const isSameList = (rule: ListRule, other: Pick<ListRule, 'type' | 'listName'>) => rule.type === other.type && rule.listName === other.listName;

/** The viewer's rules for filing entries in their AniList custom lists. */
class ListRulesStore {
  // <-- Les règles valent pour le compte où elles ont été activées : changer de compte ne doit rien ranger sans accord -->
  private isOwnAccount = $derived(session.viewer !== null && session.settings?.listRulesViewerId === session.viewer.id);
  isEnabled = $derived((session.settings?.areListRulesApplied ?? false) && this.isOwnAccount);
  /** The option is on, but for another AniList account. */
  isPausedHere = $derived((session.settings?.areListRulesApplied ?? false) && !this.isOwnAccount);
  display: StatusListDisplay = $derived(session.settings?.statusListDisplay ?? 'keep');
  private rules = $derived(session.settings?.listRules ?? []);

  /** The rules of a type, in the order of the lists on AniList. */
  rulesFor(type: MediaType): ListRule[] {
    const names = session.customListNames(type);
    const rankOf = (rule: ListRule) => (names.includes(rule.listName) ? names.indexOf(rule.listName) : names.length);
    return this.rules.filter((rule) => rule.type === type).sort((a, b) => rankOf(a) - rankOf(b));
  }

  problemOf(rule: Pick<ListRule, 'type' | 'listName'>): RuleProblem | null {
    if (rule.type === 'ANIME' && rule.listName === session.settings?.groupWatchListName) return 'groupWatchList';
    return session.customListNames(rule.type).includes(rule.listName) ? null : 'missingList';
  }

  /** The rules that file entries now; empty while the option is off. */
  activeRules(type: MediaType): ListRule[] {
    return this.isEnabled ? this.rulesFor(type).filter((rule) => !this.problemOf(rule)) : [];
  }

  /** The list is filled by a rule, so a hand-made change to it would not last. */
  isRuled(type: MediaType, listName: string): boolean {
    return this.activeRules(type).some((rule) => rule.listName === listName);
  }

  /** What the rules add to a save so the entry lands in its lists; empty when it is already there. */
  changesFor(media: MediaSummary, entry: ListEntry | undefined, changes: ListEntryChanges): ListEntryChanges {
    const rules = this.activeRules(media.type);
    const status = changes.status ?? entry?.status;
    if (!rules.length || !status) return {};
    const saved = currentFiling(entry);
    const current = { customLists: changes.customLists ?? saved.customLists, isHidden: changes.hiddenFromStatusLists ?? saved.isHidden };
    return filingChanges(current, filingFor(media, status, current, rules, this.display));
  }

  issueOf(entry: ListEntry): FilingIssue | null {
    const rules = this.activeRules(entry.media.type);
    return rules.length ? filingIssueOf(entry, rules, this.display) : null;
  }

  /** Turns the filing on for the signed-in account, or off. */
  async setEnabled(isEnabled: boolean): Promise<void> {
    await session.updateSettings({ areListRulesApplied: isEnabled, listRulesViewerId: session.viewer?.id });
  }

  /** Adds rules, or replaces the ones of the same lists, creating on AniList the lists it doesn't have. */
  async save(type: MediaType, rules: ListRule[], replaced?: ListRule): Promise<void> {
    const known = session.customListNames(type);
    const missing = rules.map((rule) => rule.listName).filter((name) => !known.includes(name));
    if (missing.length) await session.addCustomLists(type, missing);
    const kept = this.rules.filter((rule) => !(replaced && isSameList(rule, replaced)) && !rules.some((added) => isSameList(rule, added)));
    await session.updateSettings({ listRules: [...kept, ...rules] });
  }

  /** Forgets a rule; its list and what it holds stay on AniList. */
  async remove(removed: ListRule): Promise<void> {
    await session.updateSettings({ listRules: this.rules.filter((rule) => !isSameList(rule, removed)) });
  }
}

export const listRules = new ListRulesStore();
