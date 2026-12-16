<script lang="ts">
  import Icon from '../../components/Icon.svelte';
  import type { DatePart, SettingsPatch } from '../../lib/bridge';
  import { dateFieldOrderFor, datePartLabels, datePartText, defaultDateFieldOrder } from '../../lib/dateFields';
  import { moveItem } from '../../lib/reorder';
  import { session } from '../../state/session.svelte';

  interface Props {
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { update }: Props = $props();

  const order = $derived(dateFieldOrderFor(session.settings?.dateFieldOrder));
  const today = new Date();
  const example: Record<DatePart, string> = {
    day: datePartText('day', today.getDate()),
    month: datePartText('month', today.getMonth() + 1),
    year: datePartText('year', today.getFullYear()),
  };
  const isDefault = $derived(order.every((part, index) => part === defaultDateFieldOrder[index]));

  let draggedPart = $state<DatePart | null>(null);
  let overPart = $state<DatePart | null>(null);

  function endDrag() {
    draggedPart = null;
    overPart = null;
  }

  // <-- Lâcher une case sur une autre lui prend sa place, la troisième se décale -->
  function drop(target: DatePart) {
    const moved = draggedPart;
    endDrag();
    if (!moved || moved === target) return;
    void update({ dateFieldOrder: moveItem(order, order.indexOf(moved), order.indexOf(target)) });
  }

  function shift(part: DatePart, offset: -1 | 1) {
    const index = order.indexOf(part);
    void update({ dateFieldOrder: moveItem(order, index, index + offset) });
  }
</script>

<!-- Ordre des cases de date -->
<section class="card settings-card" style:--accent="var(--colorSky)">
  <h2 class="note-label">Dates</h2>
  <p class="settings-hint">L’ordre des cases quand tu écris une date (début et fin d’un anime dans ta liste). Fais glisser les étiquettes pour les ranger.</p>
  <ol class="parts">
    {#each order as part, index (part)}
      <li
        class="part"
        class:is-dragged={draggedPart === part}
        class:is-target={overPart === part && draggedPart !== part}
        draggable="true"
        ondragstart={(event) => {
          draggedPart = part;
          event.dataTransfer?.setData('text/plain', part);
        }}
        ondragover={(event) => {
          if (!draggedPart) return;
          event.preventDefault();
          overPart = part;
        }}
        ondrop={() => drop(part)}
        ondragend={endDrag}
      >
        <button class="arrow" type="button" aria-label="Avancer {datePartLabels[part]}" disabled={index === 0} onclick={() => shift(part, -1)}>
          <Icon name="chevronLeft" size={12} />
        </button>
        <span class="name">{datePartLabels[part]}</span>
        <button class="arrow" type="button" aria-label="Reculer {datePartLabels[part]}" disabled={index === order.length - 1} onclick={() => shift(part, 1)}>
          <Icon name="chevronRight" size={12} />
        </button>
      </li>
    {/each}
  </ol>
  <p class="example">
    <span class="faint">Aujourd’hui s’écrit</span>
    <span class="digits">{order.map((part) => example[part]).join(' / ')}</span>
    {#if !isDefault}
      <button class="btn btn-ghost btn-sm" type="button" onclick={() => update({ dateFieldOrder: defaultDateFieldOrder })}>
        <Icon name="refresh" size={12} /> Jour / Mois / Année
      </button>
    {/if}
  </p>
</section>

<style>
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* <-- Étiquette à saisir, posée de travers comme un autocollant --> */
  .part {
    display: flex;
    align-items: center;
    gap: var(--space1);
    padding: var(--space1) var(--space2);
    border: var(--outline);
    border-radius: var(--radiusSmall);
    background: var(--colorPaper);
    box-shadow: var(--stickerShadow);
    cursor: grab;
    transform: rotate(-1.5deg);
    transition: transform 0.2s var(--easeSpring);
  }

  .part:nth-child(2) {
    transform: rotate(1deg);
  }

  .part:hover {
    transform: rotate(0deg) translateY(-2px);
  }

  .part.is-dragged {
    opacity: 0.4;
  }

  .part.is-target {
    outline: 3px dashed var(--colorStrawberry);
    outline-offset: 3px;
  }

  .name {
    min-width: 4em;
    font-weight: 800;
    text-align: center;
  }

  .arrow {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--textMain);
    cursor: pointer;
  }

  .arrow:hover:not(:disabled) {
    background: var(--colorSunken);
  }

  .arrow:disabled {
    opacity: 0.25;
    cursor: default;
  }

  .example {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
    margin-top: var(--space4);
  }

  .digits {
    font-family: var(--fontFile);
    font-weight: 700;
  }
</style>
