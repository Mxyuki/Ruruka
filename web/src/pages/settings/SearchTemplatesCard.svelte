<script lang="ts">
  import type { SettingsPatch } from '../../lib/bridge';
  import type { SearchSubject } from '../../lib/searchSite';
  import { hasExplainedFilters } from '../../lib/siteAddress';
  import { session } from '../../state/session.svelte';
  import SearchFilterGuide from './SearchFilterGuide.svelte';
  import SearchTemplateField from './SearchTemplateField.svelte';

  interface Props {
    update: (patch: SettingsPatch) => Promise<void>;
  }

  let { update }: Props = $props();

  const exampleAnime: SearchSubject = {
    title: {
      romaji: 'Sousou no Frieren 2nd Season',
      english: 'Frieren: Beyond Journey’s End Season 2',
      native: '葬送のフリーレン 第2期',
      userPreferred: 'Sousou no Frieren 2nd Season',
    },
  };
  const exampleEpisode: SearchSubject = { ...exampleAnime, episode: 5 };
</script>

<!-- Sans site de recherche, il n'y a rien à régler ici -->
{#if session.searchSite}
  <section class="card settings-card" style:--accent="var(--colorSky)">
    <h2 class="note-label">Mes recherches</h2>
    <p class="settings-hint">
      Une recherche par ligne. Ruruka les lance toutes, lit chaque page de résultats et les range dans un onglet : VOSTFR, multi-sous-titres, anglais. D’origine, une
      ligne vise chacune de ces langues. Les balises sont remplacées par les infos de l’anime ; sous chaque champ, un exemple.
    </p>

    <SearchTemplateField kind="anime" label="Un anime entier" hint="Pour le bouton « Rechercher » de sa page." example={exampleAnime} {update} />
    <SearchTemplateField kind="episode" label="Un seul épisode" hint="Pour un épisode qui te manque, sur sa page, l’accueil ou les notifications." example={exampleEpisode} {update} />

    {#if hasExplainedFilters(session.searchSite)}<SearchFilterGuide />{/if}
  </section>
{/if}
