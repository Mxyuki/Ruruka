<script lang="ts" module>
  import type { MediaListStatus } from '../../api/types';

  /** Everything, one status, or a custom list (« list: » before its name). */
  export type ListTabKey = MediaListStatus | 'ALL' | `list:${string}`;

  export interface ListTab {
    key: ListTabKey;
    label: string;
    count: number;
    /** The colour of a status; custom lists have none. */
    color?: string;
  }
</script>

<script lang="ts">
  interface Props {
    tabs: ListTab[];
    active: ListTabKey;
    onpick: (key: ListTabKey) => void;
  }

  let { tabs, active, onpick }: Props = $props();
</script>

<div class="tabs" role="tablist">
  {#each tabs as tab (tab.key)}
    <button class="chip" class:is-active={active === tab.key} role="tab" aria-selected={active === tab.key} type="button" onclick={() => onpick(tab.key)}>
      {#if tab.color}<span class="dot" style:background={tab.color}></span>{/if}
      {tab.label} <span class="count">{tab.count}</span>
    </button>
  {/each}
</div>

<style>
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
  }

  .chip {
    border: 0;
    cursor: pointer;
  }

  .count {
    color: var(--textFaint);
    font-size: var(--fontSizeXs);
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
</style>
