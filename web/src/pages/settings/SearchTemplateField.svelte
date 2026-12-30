<script lang="ts">
  import type { SettingsPatch } from '../../lib/bridge';
  import { defaultSearchTemplates, fillTemplate, searchTags, unknownTags, type SearchKind, type SearchSubject } from '../../lib/searchSite';
  import { siteSearch } from '../../state/siteSearch.svelte';

  interface Props {
    kind: SearchKind;
    label: string;
    hint: string;
    /** What the preview searches for. */
    example: SearchSubject;
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { kind, label, hint, example, update }: Props = $props();

  let draft = $derived(siteSearch.templates[kind]);
  let field = $state<HTMLTextAreaElement>();

  const isDefault = $derived(draft.trim() === defaultSearchTemplates[kind]);
  const strangers = $derived(unknownTags(draft, kind));

  // <-- Un champ vidé reprend les recherches d'origine, enregistrées vides pour suivre les mises à jour de Ruruka -->
  async function save(text: string) {
    draft = text.trim() || defaultSearchTemplates[kind];
    if (draft === siteSearch.templates[kind]) return;
    const template = draft === defaultSearchTemplates[kind] ? '' : draft;
    await update(kind === 'anime' ? { animeSearchTemplate: template } : { episodeSearchTemplate: template });
  }

  function insertTag(name: string) {
    if (!field) return;
    field.setRangeText(`<${name}>`, field.selectionStart, field.selectionEnd, 'end');
    draft = field.value;
    field.focus();
  }
</script>

<div class="field">
  <label>
    <span class="field-label">{label}</span>
    <span class="hint">{hint}</span>
    <textarea class="input" rows="4" spellcheck="false" bind:this={field} bind:value={draft} onblur={() => save(draft)}></textarea>
  </label>

  <!-- Balises à insérer ; le champ garde le curseur pendant le clic -->
  <div class="tags">
    {#each searchTags[kind] as tag (tag.name)}
      <button class="chip" type="button" title="Insérer cette balise" onmousedown={(event) => event.preventDefault()} onclick={() => insertTag(tag.name)}>
        <code>&lt;{tag.name}&gt;</code> <span class="meaning">{tag.meaning}</span>
      </button>
    {/each}
  </div>

  {#if strangers.length}
    <p class="warning">Balise inconnue ici, cherchée telle quelle : {strangers.join(', ')}</p>
  {/if}

  <!-- Ce que la recherche donne sur un vrai titre -->
  <ol class="preview">
    {#each fillTemplate(draft, example) as search, index (index)}
      <li><code>{search}</code></li>
    {/each}
  </ol>

  {#if !isDefault}
    <button class="btn btn-ghost btn-sm reset" type="button" onclick={() => save('')}>Remettre les recherches d’origine</button>
  {/if}
</div>

<style>
  .field {
    display: grid;
    gap: var(--space3);
    margin-top: var(--space5);
  }

  label {
    display: grid;
    gap: var(--space2);
  }

  .hint,
  .meaning {
    color: var(--textFaint);
    font-size: var(--fontSizeSm);
  }

  textarea {
    font-family: var(--fontFile);
    font-size: var(--fontSizeSm);
    resize: vertical;
  }

  code {
    font-family: var(--fontFile);
    overflow-wrap: anywhere;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
  }

  .tags .chip {
    padding: 2px 10px;
    cursor: pointer;
  }

  .meaning {
    font-size: var(--fontSizeXs);
    font-weight: 600;
  }

  .warning {
    color: var(--colorWarning);
    font-size: var(--fontSizeSm);
  }

  .preview {
    display: grid;
    gap: var(--space1);
    margin: 0;
    padding: var(--space3) var(--space3) var(--space3) var(--space6);
    border-radius: var(--radiusSmall);
    background: var(--colorSunken);
    color: var(--textSoft);
    font-size: var(--fontSizeXs);
  }

  .reset {
    justify-self: start;
  }
</style>
