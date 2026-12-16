<script lang="ts">
  import type { MediaSeason } from '../../api/types';
  import { formatSeason } from '../../lib/format';
  import { anySeason, seasonOrder, type SeasonPoint, type SeasonRange } from './seasonRange';

  interface Props {
    range: SeasonRange;
  }

  let { range = $bindable() }: Props = $props();

  type Mode = 'all' | 'single' | 'between';

  let mode = $state<Mode>('all');
  let fromSeason = $state<MediaSeason | null>(null);
  let fromYear = $state<number | null>(null);
  let toSeason = $state<MediaSeason | null>(null);
  let toYear = $state<number | null>(null);

  const pointOf = (season: MediaSeason | null, year: number | null): SeasonPoint | null => (year ? { season, year } : null);

  // <-- Une seule saison est un intervalle dont les deux bouts se touchent ; une année vide laisse le bout ouvert -->
  $effect(() => {
    if (mode === 'all') range = anySeason;
    else if (mode === 'single') range = { from: pointOf(fromSeason, fromYear), to: pointOf(fromSeason, fromYear) };
    else range = { from: pointOf(fromSeason, fromYear), to: pointOf(toSeason, toYear) };
  });

  const modes: [Mode, string][] = [
    ['all', 'Toutes les saisons'],
    ['single', 'Une saison'],
    ['between', 'Entre deux saisons'],
  ];
</script>

{#snippet seasonPicker(label: string, season: MediaSeason | null, year: number | null, onseason: (value: MediaSeason | null) => void, onyear: (value: number | null) => void)}
  <span class="bound">
    <span class="word">{label}</span>
    <select class="select" aria-label="{label} : saison" value={season} onchange={(event) => onseason((event.currentTarget.value || null) as MediaSeason | null)}>
      <option value="">Toute l’année</option>
      {#each seasonOrder as option (option)}<option value={option}>{formatSeason(option)}</option>{/each}
    </select>
    <input
      class="input year"
      type="number"
      min="1940"
      max="2100"
      placeholder="Année"
      aria-label="{label} : année"
      value={year ?? ''}
      oninput={(event) => onyear(Number(event.currentTarget.value) || null)}
    />
  </span>
{/snippet}

<!-- Période de sortie : une saison, ou de telle saison à telle autre -->
<div class="season-filter">
  <span class="field-label">Sortie</span>
  {#each modes as [value, label] (value)}
    <button class="chip" class:is-active={mode === value} type="button" onclick={() => (mode = value)}>{label}</button>
  {/each}

  {#if mode === 'single'}
    {@render seasonPicker('En', fromSeason, fromYear, (value) => (fromSeason = value), (value) => (fromYear = value))}
  {:else if mode === 'between'}
    {@render seasonPicker('Du', fromSeason, fromYear, (value) => (fromSeason = value), (value) => (fromYear = value))}
    {@render seasonPicker('au', toSeason, toYear, (value) => (toSeason = value), (value) => (toYear = value))}
    <span class="faint tip">Laisse une année vide pour ne pas fixer ce bout.</span>
  {/if}
</div>

<style>
  .season-filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
    margin-bottom: var(--space4);
  }

  .season-filter .field-label {
    margin: 0 var(--space1) 0 0;
  }

  .chip {
    border: 0;
    cursor: pointer;
    font-size: var(--fontSizeXs);
  }

  .bound {
    display: flex;
    align-items: center;
    gap: var(--space1);
  }

  .word {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .select {
    width: 140px;
  }

  .year {
    width: 90px;
  }

  .tip {
    font-family: var(--fontHand);
  }
</style>
