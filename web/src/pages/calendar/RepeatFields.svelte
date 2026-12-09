<script lang="ts">
  import NumberStepper from '../../components/NumberStepper.svelte';
  import { addDays, dateFromKey, formatShortDay, formatWeekday } from './calendarDates';

  interface Props {
    /** First day, as "yyyy-mm-dd"; empty while none is chosen. */
    eventDate: string;
    repeatCount: number;
    repeatEveryDays: number;
  }

  let { eventDate, repeatCount = $bindable(), repeatEveryDays = $bindable() }: Props = $props();

  const maxRepeatCount = 104;
  const maxRepeatEveryDays = 60;
  const daysPerWeek = 7;

  const summary = $derived.by(() => {
    if (!eventDate) return '';
    const firstDay = dateFromKey(eventDate);
    if (repeatCount === 1) return `Une seule fois, le ${formatShortDay(firstDay)}.`;
    const lastDay = formatShortDay(addDays(firstDay, (repeatCount - 1) * repeatEveryDays));
    if (repeatEveryDays === daysPerWeek) return `${repeatCount} fois, chaque ${formatWeekday(firstDay)}, jusqu'au ${lastDay}.`;
    if (repeatEveryDays === 1) return `${repeatCount} jours de suite, jusqu'au ${lastDay}.`;
    return `${repeatCount} fois, tous les ${repeatEveryDays} jours, jusqu'au ${lastDay}.`;
  });
</script>

<!-- Répétition : combien de fois, et tous les combien de jours -->
<div class="repeat">
  <div>
    <span class="field-label">Nombre de fois</span>
    <NumberStepper label="Nombre de fois" min={1} max={maxRepeatCount} value={repeatCount} onchange={(count) => (repeatCount = count)} />
  </div>
  {#if repeatCount > 1}
    <div>
      <span class="field-label">Tous les … jours</span>
      <NumberStepper label="Jours entre deux fois" min={1} max={maxRepeatEveryDays} value={repeatEveryDays} onchange={(days) => (repeatEveryDays = days)} />
    </div>
  {/if}
  <span class="hint">{summary}</span>
</div>

<style>
  .repeat {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space3) var(--space4);
  }

  .hint {
    padding-bottom: var(--space2);
    color: var(--textSoft);
    font-size: var(--fontSizeSm);
  }
</style>
