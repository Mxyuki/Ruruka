<script lang="ts" generics="Item">
  import type { Snippet } from 'svelte';

  interface Props {
    items: Item[];
    keyOf: (item: Item) => string;
    row: Snippet<[Item]>;
  }

  let { items, keyOf, row }: Props = $props();

  const firstCount = 20;
  let showsAll = $state(false);
  const shown = $derived(showsAll ? items : items.slice(0, firstCount));
</script>

<ul class="card">
  {#each shown as item (keyOf(item))}
    {@render row(item)}
  {/each}
</ul>
{#if items.length > firstCount}
  <button class="btn btn-ghost btn-sm" type="button" onclick={() => (showsAll = !showsAll)}>
    {showsAll ? 'Voir moins' : `Voir les ${items.length - firstCount} suivants`}
  </button>
{/if}

<style>
  ul {
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
  }

  ul > :global(li + li) {
    border-top: 1px dashed var(--colorLineStrong);
  }

  button {
    margin-top: var(--space3);
  }
</style>
