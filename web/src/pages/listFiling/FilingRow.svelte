<script lang="ts">
  import Icon from '../../components/Icon.svelte';
  import { formatEnum, formatListStatus } from '../../lib/format';
  import type { FilingIssue } from '../../lib/listRules';
  import { mediaPath } from '../../lib/routes';
  import { listFiling } from '../../state/listFiling.svelte';
  import { toasts } from '../../state/toasts.svelte';

  interface Props {
    issue: FilingIssue;
  }

  let { issue }: Props = $props();

  const media = $derived(issue.entry.media);
  const statusLabel = $derived(formatListStatus(issue.entry.status, media.type));
  const facts = $derived([statusLabel, formatEnum(media.status), formatEnum(media.format)].filter(Boolean).join(' · '));
  let isSaving = $state(false);

  async function fix() {
    isSaving = true;
    try {
      await listFiling.fixOne(issue);
    } catch (error) {
      toasts.error(error, `Impossible de ranger ${media.title.userPreferred}`);
    } finally {
      isSaving = false;
    }
  }
</script>

<div class="row">
  <a href="#{mediaPath(media.id)}" class="cover"><img src={media.coverImage.medium} alt="" loading="lazy" width="40" height="56" /></a>
  <div class="text">
    <a href="#{mediaPath(media.id)}" class="title">{media.title.userPreferred}</a>
    <span class="faint">{facts}</span>
  </div>
  <!-- D'où il part et où il va -->
  <div class="move">
    {#each issue.leaves as name (name)}<del>{name}</del>{/each}
    {#if issue.joins.length}
      <Icon name="chevronRight" size={14} />
      {#each issue.joins as name (name)}<ins>{name}</ins>{/each}
    {:else if issue.leaves.length}
      <span class="faint">aucune règle ne le prend</span>
    {/if}
    {#if issue.visibility}
      <span class="faint">{issue.visibility === 'hide' ? 'à cacher de' : 'à remontrer dans'} « {statusLabel} »</span>
    {/if}
  </div>
  <button class="btn btn-sm" type="button" disabled={isSaving || listFiling.progress !== null} onclick={fix}>{isSaving ? 'On range…' : 'Corriger'}</button>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space3);
    padding: 6px var(--space3);
    border: var(--outline);
    border-radius: var(--radiusSticker);
    background: var(--colorPaper);
    content-visibility: auto;
    contain-intrinsic-size: auto 72px;
  }

  .cover img {
    border: var(--outlineThin);
    border-radius: 6px;
    object-fit: cover;
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .text .faint,
  .move {
    font-size: var(--fontSizeSm);
  }

  .title {
    overflow: hidden;
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title:hover {
    text-decoration: underline;
    text-decoration-color: var(--colorStar);
    text-decoration-thickness: 3px;
  }

  .move {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space1) var(--space2);
  }

  /* <-- La liste quittée est barrée au fil rouge, la nouvelle surlignée --> */
  del {
    color: var(--textFaint);
    text-decoration-color: var(--colorThread);
    text-decoration-thickness: 2px;
  }

  ins {
    padding: 0 var(--space2);
    border-radius: 4px;
    background: var(--colorBlond);
    font-weight: 800;
    text-decoration: none;
  }
</style>
