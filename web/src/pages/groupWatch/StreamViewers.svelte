<script lang="ts">
  import { groupWatch } from '../../state/groupWatch.svelte';
  import { watchStream, type ViewerStatus } from '../../state/watchStream.svelte';

  const statusLabels: Record<ViewerStatus, string> = {
    waiting: 'attend ton accord',
    connecting: 'connexion directe…',
    connected: 'reçoit le flux',
  };
</script>

{#if !groupWatch.shared}
  <p class="muted">Lance un épisode depuis tes dossiers : le flux démarre avec lui.</p>
{/if}
{#if !watchStream.viewers.length}
  <p class="muted">
    Ouvre le flux à un ami dans la liste ci-dessus, même avant de lancer quoi que ce soit : son Ruruka le recevra tout seul. Les autres
    peuvent le demander depuis leur séance.
  </p>
{/if}

{#if watchStream.viewers.length}
  <ul>
    {#each watchStream.viewers as viewer (viewer.friendId)}
      <li>
        <span><strong>{viewer.name}</strong> · {statusLabels[viewer.status]}</span>
        {#if viewer.status === 'waiting'}
          <button class="btn btn-secondary btn-sm" type="button" onclick={() => watchStream.allow(viewer.friendId, true)}>Accepter</button>
        {/if}
        <button class="btn btn-ghost btn-sm" type="button" onclick={() => watchStream.allow(viewer.friendId, false)}>
          {viewer.status === 'waiting' ? 'Refuser' : 'Couper son flux'}
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  p {
    margin: 0;
  }

  ul {
    display: grid;
    gap: var(--space2);
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
  }

  span {
    flex: 1;
    min-width: 160px;
  }
</style>
