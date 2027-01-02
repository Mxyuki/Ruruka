import { describeRule, type FilingIssue, type ListRule } from '../../lib/listRules';

/** Entries out of place for the same reason, shown and fixed together. */
export interface FilingGroup {
  key: string;
  title: string;
  note: string;
  issues: FilingIssue[];
}

/**
 * The intruders of each ruled list, in the order of the rules, then the entries only missing from a list,
 * then the ones only to hide or show. An entry wrongly in two lists shows under both.
 */
export function groupIssues(issues: FilingIssue[], rules: ListRule[]): FilingGroup[] {
  const intruders = rules.map((rule) => ({
    key: `list:${rule.listName}`,
    title: rule.listName,
    note: `Sa règle : ${describeRule(rule)}. Ces dossiers n’y correspondent pas.`,
    issues: issues.filter((issue) => issue.leaves.includes(rule.listName)),
  }));
  const unfiled = issues.filter((issue) => !issue.leaves.length && issue.joins.length);
  const visibility = issues.filter((issue) => !issue.leaves.length && !issue.joins.length);
  return [
    ...intruders,
    { key: 'unfiled', title: 'Pas encore rangés', note: 'Une règle leur correspond, mais ils ne sont pas dans sa liste.', issues: unfiled },
    { key: 'visibility', title: 'Listes de statut AniList', note: 'Dans les bonnes listes perso, mais pas affichés comme tu l’as choisi dans les réglages.', issues: visibility },
  ].filter((group) => group.issues.length);
}
