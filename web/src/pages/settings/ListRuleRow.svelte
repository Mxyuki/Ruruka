<script lang="ts">
  import Icon from '../../components/Icon.svelte';
  import { pluralize } from '../../lib/format';
  import { describeRule, matchesRule, type ListRule } from '../../lib/listRules';
  import { listRules, type RuleProblem } from '../../state/listRules.svelte';
  import { mediaList } from '../../state/mediaList.svelte';

  interface Props {
    rule: ListRule;
    onedit: () => void;
    onremove: () => void;
  }

  let { rule, onedit, onremove }: Props = $props();

  const problemNotes: Record<RuleProblem, string> = {
    missingList: 'Cette liste n’est pas sur ton compte AniList : modifie la règle et enregistre pour la créer, ou choisis-en une autre.',
    groupWatchList: 'En pause : cette liste est celle de tes group watch, remplie depuis leur page.',
  };

  const problem = $derived(listRules.problemOf(rule));
  const matchCount = $derived(mediaList.list(rule.type).filter((entry) => matchesRule(rule, entry.media, entry.status)).length);
</script>

<li class:is-paused={problem}>
  <div class="text">
    <strong>{rule.listName}</strong>
    <span class="faint">{describeRule(rule)}</span>
    {#if problem}<span class="problem">{problemNotes[problem]}</span>{/if}
  </div>
  {#if mediaList.isLoaded(rule.type)}<span class="count">{pluralize(matchCount, 'dossier')}</span>{/if}
  <button class="btn btn-ghost btn-sm btn-icon" type="button" aria-label="Modifier la règle de {rule.listName}" title="Modifier" onclick={onedit}><Icon name="edit" size={14} /></button>
  <button class="btn btn-ghost btn-sm btn-icon" type="button" aria-label="Retirer la règle de {rule.listName}" title="Retirer la règle" onclick={onremove}><Icon name="trash" size={14} /></button>
</li>

<style>
  li {
    display: flex;
    align-items: center;
    gap: var(--space2);
    padding: var(--space2) var(--space3);
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    background: var(--colorPaper);
  }

  li.is-paused {
    border-style: dashed;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .text .faint {
    font-size: var(--fontSizeSm);
  }

  .problem {
    color: var(--colorWarning);
    font-size: var(--fontSizeSm);
  }

  .count {
    color: var(--textFaint);
    font-family: var(--fontFile);
    font-size: var(--fontSizeSm);
    white-space: nowrap;
  }
</style>
