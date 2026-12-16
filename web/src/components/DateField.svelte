<script lang="ts">
  import type { FuzzyDate } from '../api/types';
  import type { DatePart } from '../lib/bridge';
  import { dateFieldOrderFor, datePartLabels, datePartLengths, datePartText, readDatePart, sameFuzzyDate } from '../lib/dateFields';
  import { todayAsFuzzyDate } from '../lib/format';
  import { session } from '../state/session.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** AniList dates may lack a day or a month: each box is optional. */
    value: FuzzyDate;
    label: string;
    onchange: (date: FuzzyDate) => void;
  }

  let { value, label, onchange }: Props = $props();

  const order = $derived(dateFieldOrderFor(session.settings?.dateFieldOrder));
  const boxes: Record<DatePart, HTMLInputElement | undefined> = $state({ day: undefined, month: undefined, year: undefined });

  const textsFrom = (date: FuzzyDate): Record<DatePart, string> => ({
    day: datePartText('day', date.day),
    month: datePartText('month', date.month),
    year: datePartText('year', date.year),
  });

  // <-- Les cases gardent ce qui est tapé : une date à moitié écrite n'est jamais effacée en cours de frappe -->
  let texts = $state(textsFrom({ year: null, month: null, day: null }));
  let lastSent: FuzzyDate | null = null;

  $effect(() => {
    const incoming = value;
    if (lastSent && sameFuzzyDate(incoming, lastSent)) return;
    texts = textsFrom(incoming);
    lastSent = incoming;
  });

  function send() {
    const date = { day: readDatePart('day', texts.day), month: readDatePart('month', texts.month), year: readDatePart('year', texts.year) };
    lastSent = date;
    onchange(date);
  }

  function type(part: DatePart, input: HTMLInputElement) {
    const digits = input.value.replace(/\D/g, '').slice(0, datePartLengths[part]);
    input.value = digits;
    texts[part] = digits;
    send();
    if (digits.length < datePartLengths[part]) return;
    const next = order[order.indexOf(part) + 1];
    if (next) boxes[next]?.focus();
  }

  // <-- Effacer une case vide revient à la précédente, comme dans un champ de date classique -->
  function goBack(event: KeyboardEvent, part: DatePart) {
    if (event.key !== 'Backspace' || texts[part]) return;
    const previous = order[order.indexOf(part) - 1];
    if (!previous) return;
    event.preventDefault();
    boxes[previous]?.focus();
  }

  function setDate(date: FuzzyDate) {
    texts = textsFrom(date);
    send();
  }

  const isEmpty = $derived(!texts.day && !texts.month && !texts.year);
</script>

<!-- Jour, mois et année dans l'ordre des réglages -->
<div class="date-field" role="group" aria-label={label}>
  {#each order as part, index (part)}
    {#if index > 0}<span class="separator" aria-hidden="true">/</span>{/if}
    <input
      class="input part {part}"
      type="text"
      inputmode="numeric"
      placeholder={datePartLabels[part].charAt(0).repeat(datePartLengths[part]).toUpperCase()}
      aria-label="{label} : {datePartLabels[part].toLowerCase()}"
      value={texts[part]}
      bind:this={boxes[part]}
      oninput={(event) => type(part, event.currentTarget)}
      onkeydown={(event) => goBack(event, part)}
      onfocus={(event) => event.currentTarget.select()}
    />
  {/each}
  <button class="btn btn-ghost btn-sm btn-icon" type="button" title="Aujourd’hui" aria-label="{label} : aujourd’hui" onclick={() => setDate(todayAsFuzzyDate())}>
    <Icon name="calendar" size={14} />
  </button>
  <button class="btn btn-ghost btn-sm btn-icon" type="button" title="Effacer la date" aria-label="Effacer {label}" disabled={isEmpty} onclick={() => setDate({ year: null, month: null, day: null })}>
    <Icon name="close" size={12} />
  </button>
</div>

<style>
  .date-field {
    display: flex;
    align-items: center;
    gap: var(--space1);
  }

  .part {
    width: 3.2em;
    padding-inline: var(--space2);
    font-family: var(--fontFile);
    text-align: center;
  }

  .part.year {
    width: 4.6em;
  }

  .separator {
    color: var(--textFaint);
    font-family: var(--fontFile);
  }
</style>
