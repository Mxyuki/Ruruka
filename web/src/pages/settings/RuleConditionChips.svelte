<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: T[];
    picked: T[];
    nameOf: (option: T) => string;
    onchange: (picked: T[]) => void;
  }

  let { label, options, picked, nameOf, onchange }: Props = $props();

  // <-- L'ordre affiché est gardé quel que soit l'ordre des clics -->
  const toggle = (option: T) => onchange(options.filter((known) => (known === option ? !picked.includes(known) : picked.includes(known))));
</script>

<!-- Une condition de la règle : rien de coché accepte tout -->
<fieldset>
  <legend class="field-label">{label}</legend>
  <div class="settings-choices">
    <button class="chip" class:is-active={!picked.length} type="button" aria-pressed={!picked.length} onclick={() => onchange([])}>Tous</button>
    {#each options as option (option)}
      <button class="chip" class:is-active={picked.includes(option)} type="button" aria-pressed={picked.includes(option)} onclick={() => toggle(option)}>
        {nameOf(option)}
      </button>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
</style>
