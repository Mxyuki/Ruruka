<script lang="ts">
  interface Props {
    /** The saved volume, in %. */
    value: number;
    max?: number;
    label: string;
    onsave: (volume: number) => Promise<void>;
  }

  let { value, max = 100, label, onsave }: Props = $props();

  // <-- Le réglage n'est écrit qu'au relâchement : glisser le curseur ne doit pas réécrire settings.json à chaque pas -->
  let draggedVolume = $state<number | null>(null);
  const volume = $derived(draggedVolume ?? value);

  async function save() {
    if (draggedVolume === null) return;
    await onsave(draggedVolume);
    draggedVolume = null;
  }
</script>

<div class="volume" style:--fill="{(volume / max) * 100}%">
  <input type="range" min="0" {max} step="1" aria-label={label} value={volume} oninput={(event) => (draggedVolume = Number(event.currentTarget.value))} onchange={save} />
  <span class="readout">{volume} %</span>
</div>

<style>
  .volume {
    display: flex;
    align-items: center;
    gap: var(--space3);
  }

  .readout {
    min-width: 3.5em;
    font-size: var(--fontSizeSm);
  }

  input[type='range'] {
    flex: 1;
    max-width: 320px;
    height: 12px;
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    background: linear-gradient(90deg, var(--colorStar) var(--fill), var(--colorPaper) var(--fill));
    cursor: pointer;
    appearance: none;
  }

  input[type='range']::-webkit-slider-thumb {
    width: 22px;
    height: 22px;
    border: var(--outline);
    border-radius: 50%;
    background: var(--colorStrawberry);
    box-shadow: 2px 2px 0 var(--colorInk);
    appearance: none;
  }
</style>
