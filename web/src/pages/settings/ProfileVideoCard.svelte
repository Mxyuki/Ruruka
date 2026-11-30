<script lang="ts">
  import Toggle from '../../components/Toggle.svelte';
  import type { SettingsPatch } from '../../lib/bridge';
  import { session } from '../../state/session.svelte';
  import VolumeSlider from './VolumeSlider.svelte';

  interface Props {
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { update }: Props = $props();
</script>

<section class="card" style:--accent="var(--colorStrawberry)">
  <h2 class="note-label">Vidéos des profils</h2>
  <p class="hint">Les vidéos des profils s’arrêtent quand elles sortent de l’écran. Une seule a le son à la fois, et tu gardes pause et volume sur chacune.</p>
  <div class="option">
    <Toggle
      checked={session.settings?.isProfileVideoAutoplayed ?? true}
      label="Lancer les vidéos toutes seules quand elles arrivent à l’écran"
      onchange={(isProfileVideoAutoplayed) => update({ isProfileVideoAutoplayed })}
    />
  </div>
  <div class="option">
    <Toggle
      checked={session.settings?.isProfileVideoSoundOn ?? false}
      label="Lancer la première vidéo avec le son"
      onchange={(isProfileVideoSoundOn) => update({ isProfileVideoSoundOn })}
    />
  </div>

  <h3 class="option-title">Volume de départ</h3>
  <p class="hint">Le volume d’une vidéo quand elle prend le son, pour éviter les mauvaises surprises.</p>
  <VolumeSlider
    label="Volume de départ"
    value={session.settings?.profileVideoVolumePercent ?? 30}
    onsave={(profileVideoVolumePercent) => update({ profileVideoVolumePercent })}
  />
</section>

<style>
  section {
    position: relative;
    margin-bottom: var(--space4);
    padding: var(--space5);
  }

  .hint {
    margin: calc(var(--space2) * -1) 0 var(--space3);
    color: var(--textFaint);
    font-size: var(--fontSizeSm);
  }

  .option {
    margin-top: var(--space4);
  }

  .option-title {
    margin: var(--space5) 0 var(--space3);
    font-size: var(--fontSizeSm);
    font-weight: 800;
  }
</style>
