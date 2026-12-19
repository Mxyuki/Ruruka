<script lang="ts">
  import { listStatuses, type MediaListStatus } from '../../api/types';
  import type { CalendarCovers, SettingsPatch } from '../../lib/bridge';
  import { formatListStatus } from '../../lib/format';
  import Toggle from '../../components/Toggle.svelte';
  import { session } from '../../state/session.svelte';
  import ProfileVideoCard from './ProfileVideoCard.svelte';
  import SectionOrderDialog from './SectionOrderDialog.svelte';
  import VolumeSlider from './VolumeSlider.svelte';

  interface Props {
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { update }: Props = $props();

  const calendarCoverOptions: [CalendarCovers, string][] = [
    ['all', 'Toujours'],
    ['single', 'Seulement s’il y a un seul anime'],
    ['none', 'Jamais'],
  ];
  const compareCacheOptions: [number, string][] = [
    [0, 'Désactivée'],
    [5, '5 min'],
    [10, '10 min'],
    [30, '30 min'],
    [60, '1 h'],
  ];

  const loadedTabOptions = [2, 3, 5, 8, 12, 20];

  const readyStatuses = $derived(session.settings?.readyStatuses ?? []);

  function toggleReadyStatus(status: MediaListStatus) {
    const picked = readyStatuses.includes(status) ? readyStatuses.filter((shown) => shown !== status) : [...readyStatuses, status];
    void update({ readyStatuses: listStatuses.filter((known) => picked.includes(known)) });
  }

  let isSectionOrderOpen = $state(false);
  const hasCustomOrder = $derived(Boolean(session.settings?.mediaSectionOrder.length));
</script>

<section class="card settings-card" style:--accent="var(--colorStrawberry)">
  <h2 class="note-label">Page d’un anime ou d’un manga</h2>
  <p class="settings-hint">Choisis dans quel ordre s’affichent le résumé, les épisodes, le fil des indices, la bande-son…</p>
  <button class="btn" type="button" onclick={() => (isSectionOrderOpen = true)}>Configurer l’ordre des sections</button>
  {#if hasCustomOrder}<span class="faint custom-order">Ordre personnalisé</span>{/if}
</section>

<!-- Ce que l'accueil propose de regarder -->
<section class="card settings-card" style:--accent="var(--colorSky)">
  <h2 class="note-label">Accueil · Prêts à regarder</h2>
  <p class="settings-hint">
    Les anime dont l’épisode suivant est téléchargé, du plus avancé au moins avancé. Choisis les statuts de ta liste qui y ont leur place.
  </p>
  <div class="settings-choices">
    {#each listStatuses as status (status)}
      <button class="chip" class:is-active={readyStatuses.includes(status)} type="button" aria-pressed={readyStatuses.includes(status)} onclick={() => toggleReadyStatus(status)}>
        {formatListStatus(status)}
      </button>
    {/each}
  </div>
</section>

<!-- Volume de départ des génériques -->
<section class="card settings-card" style:--accent="var(--colorStar)">
  <h2 class="note-label">Bande-son</h2>
  <p class="settings-hint">Le volume auquel démarrent les openings et endings (MP3 ou vidéo) de « La bande-son », pour ménager tes oreilles.</p>
  <VolumeSlider label="Volume de départ des chansons" value={session.settings?.songVolumePercent ?? 75} onsave={(songVolumePercent) => update({ songVolumePercent })} />
</section>

<!-- Combien d'onglets restent chargés -->
<section class="card settings-card" style:--accent="var(--colorMauve)">
  <h2 class="note-label">Onglets</h2>
  <p class="settings-hint">
    Clic molette sur un lien : il s’ouvre dans un nouvel onglet. Le premier onglet, celui affiché et les derniers consultés restent chargés pour passer
    de l’un à l’autre sans attendre ; les autres se mettent en veille et se rechargent à l’ouverture. Plus il y en a, plus Ruruka utilise de mémoire.
  </p>
  <div class="settings-choices">
    {#each loadedTabOptions as count (count)}
      <button class="chip" class:is-active={session.settings?.loadedTabCount === count} type="button" onclick={() => update({ loadedTabCount: count })}>
        {count} récents
      </button>
    {/each}
  </div>
</section>

<!-- Les amis croisés en séance -->
<section class="card settings-card" style:--accent="var(--colorSky)">
  <h2 class="note-label">Group watch</h2>
  <p class="settings-hint">
    Quand un épisode se termine pendant une séance, Ruruka retient qui était là et te propose de les noter sur la page Group watch. Rien n’est écrit
    sans ton accord.
  </p>
  <Toggle
    checked={session.settings?.areSessionPartnersRemembered ?? true}
    label="Retenir les amis de séance"
    onchange={(checked) => update({ areSessionPartnersRemembered: checked })}
  />
</section>

<!-- Les images des cases du calendrier -->
<section class="card settings-card" style:--accent="var(--colorSky)">
  <h2 class="note-label">Calendrier</h2>
  <p class="settings-hint">Les images des anime qui sortent ce jour-là, dans les cases du calendrier. Jusqu’à quatre tiennent dans une case.</p>
  <div class="settings-choices">
    {#each calendarCoverOptions as [value, label] (value)}
      <button class="chip" class:is-active={session.settings?.calendarCovers === value} type="button" onclick={() => update({ calendarCovers: value })}>
        {label}
      </button>
    {/each}
  </div>
</section>

<!-- Combien de temps une comparaison garde les deux listes -->
<section class="card settings-card" style:--accent="var(--colorMauve)">
  <h2 class="note-label">Comparer nos carnets</h2>
  <p class="settings-hint">
    Les deux listes restent en mémoire ce temps-là : revenir sur une comparaison ne les redemande pas à AniList. Le bouton « Relever à nouveau » force la mise à jour.
  </p>
  <div class="settings-choices">
    {#each compareCacheOptions as [minutes, label] (minutes)}
      <button class="chip" class:is-active={session.settings?.compareCacheMinutes === minutes} type="button" onclick={() => update({ compareCacheMinutes: minutes })}>
        {label}
      </button>
    {/each}
  </div>
</section>

<ProfileVideoCard {update} />

<SectionOrderDialog open={isSectionOrderOpen} onclose={() => (isSectionOrderOpen = false)} />

<style>
  .custom-order {
    margin-left: var(--space3);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
