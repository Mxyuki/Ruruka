<script lang="ts">
  import type { SessionPartners } from '../../lib/sessionPartners';
  import { mediaPath } from '../../lib/routes';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';

  /** Names left unticked, by anime. */
  let unticked = $state<Record<number, string[]>>({});
  let savingId = $state<number | null>(null);

  const keptNames = (suggestion: SessionPartners) => suggestion.names.filter((name) => !unticked[suggestion.mediaId]?.includes(name));

  function toggle(suggestion: SessionPartners, name: string) {
    const current = unticked[suggestion.mediaId] ?? [];
    unticked[suggestion.mediaId] = current.includes(name) ? current.filter((other) => other !== name) : [...current, name];
  }

  async function accept(suggestion: SessionPartners) {
    savingId = suggestion.mediaId;
    try {
      await sharedWatches.acceptSuggestion(suggestion, keptNames(suggestion));
      toasts.success(`C’est noté pour ${suggestion.title} !`);
    } catch (error) {
      toasts.error(error, 'Impossible de noter les participants');
    } finally {
      savingId = null;
    }
  }
</script>

<!-- Bulle de Mashutan : les amis croisés en séance, à garder ou non -->
<section class="suggestions">
  <h2 class="note-label">Vu en séance</h2>
  {#each sharedWatches.suggestions as suggestion (suggestion.mediaId)}
    {@const isListed = sharedWatches.isGroupWatch(suggestion.mediaId)}
    <div class="suggestion card">
      <a href="#{mediaPath(suggestion.mediaId)}"><img src={suggestion.coverUrl} alt="" loading="lazy" /></a>
      <div class="text">
        <p>Tu as regardé <a class="title" href="#{mediaPath(suggestion.mediaId)}">{suggestion.title}</a> avec :</p>
        <div class="names">
          {#each suggestion.names as name (name)}
            <label class="chip" class:is-active={!unticked[suggestion.mediaId]?.includes(name)}>
              <input class="visually-hidden" type="checkbox" checked={!unticked[suggestion.mediaId]?.includes(name)} onchange={() => toggle(suggestion, name)} />
              @{name}
            </label>
          {/each}
        </div>
        {#if !isListed && sharedWatches.hasList}
          <p class="faint hint">Il rejoindra aussi ta liste « {sharedWatches.listName} ».</p>
        {/if}
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-sm" type="button" disabled={savingId !== null || !keptNames(suggestion).length} onclick={() => accept(suggestion)}>Noter</button>
        <button class="btn btn-ghost btn-sm" type="button" disabled={savingId !== null} onclick={() => sharedWatches.dismissSuggestion(suggestion.mediaId)}>Ignorer</button>
      </div>
    </div>
  {/each}
</section>

<style>
  .suggestions {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
    margin-bottom: var(--space5);
  }

  .suggestion {
    display: flex;
    align-items: center;
    gap: var(--space3);
    padding: var(--space2) var(--space3);
    background: var(--colorBlond);
  }

  .suggestion img {
    display: block;
    width: 36px;
    height: 50px;
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    object-fit: cover;
  }

  .text {
    flex: 1;
    min-width: 0;
  }

  .title {
    font-weight: 800;
  }

  .names {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space1);
    margin-top: var(--space1);
  }

  .names label {
    cursor: pointer;
  }

  .hint {
    margin-top: var(--space1);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .actions {
    display: flex;
    gap: var(--space1);
  }
</style>
