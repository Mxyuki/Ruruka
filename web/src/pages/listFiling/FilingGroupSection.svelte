<script lang="ts">
  import { listFiling } from '../../state/listFiling.svelte';
  import type { FilingGroup } from './filingGroups';
  import FilingRow from './FilingRow.svelte';

  interface Props {
    group: FilingGroup;
    onfix: () => void;
  }

  let { group, onfix }: Props = $props();

  const firstRowCount = 15;
  let isExpanded = $state(false);

  const shownIssues = $derived(isExpanded ? group.issues : group.issues.slice(0, firstRowCount));
  const hiddenCount = $derived(group.issues.length - shownIssues.length);
</script>

<section>
  <header>
    <div>
      <h2 class="note-label">{group.title} <span class="count">{group.issues.length}</span></h2>
      <p class="faint">{group.note}</p>
    </div>
    {#if group.issues.length > 1}
      <button class="btn btn-secondary btn-sm" type="button" disabled={listFiling.progress !== null} onclick={onfix}>Corriger les {group.issues.length}</button>
    {/if}
  </header>
  <div class="rows">
    {#each shownIssues as issue (issue.entry.id)}
      <FilingRow {issue} />
    {/each}
  </div>
  {#if hiddenCount}
    <button class="btn btn-ghost btn-sm" type="button" onclick={() => (isExpanded = true)}>Afficher les {hiddenCount} autres</button>
  {/if}
</section>

<style>
  section {
    margin-top: var(--space6);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space3);
    margin-bottom: var(--space3);
  }

  .note-label {
    margin-bottom: 0;
  }

  .count {
    color: var(--textFaint);
    font-family: var(--fontFile);
    font-size: var(--fontSizeMd);
  }

  header .faint {
    font-size: var(--fontSizeSm);
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
    margin-bottom: var(--space2);
  }
</style>
