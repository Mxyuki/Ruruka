<script lang="ts">
  import { onMount } from 'svelte';
  import { forgetReleases } from '../../api/searchSite';
  import type { FranchiseEntry, MediaDetails } from '../../api/queries/media';
  import EmptyState from '../../components/EmptyState.svelte';
  import Icon from '../../components/Icon.svelte';
  import LoadingState from '../../components/LoadingState.svelte';
  import PageHeader from '../../components/PageHeader.svelte';
  import type { ReleaseLanguage } from '../../lib/bridge';
  import { airedEpisodeCount } from '../../lib/format';
  import { mediaPath, releasesPath } from '../../lib/routes';
  import { siteSearch } from '../../state/siteSearch.svelte';
  import ReleaseGroups from './ReleaseGroups.svelte';
  import SearchProgressBar from './SearchProgressBar.svelte';
  import { releaseLanguages } from './releaseLabels';
  import { releasesOfEpisode } from './releasePacks';
  import { ReleaseSearch } from './releaseSearch.svelte';
  import { placeRelease, topicOf } from './releaseTopic';

  interface Props {
    media: MediaDetails;
    franchise: FranchiseEntry[];
    episode?: number;
  }

  let { media, franchise, episode }: Props = $props();

  const search = new ReleaseSearch();
  const subject = $derived({ title: media.title, episode });
  const urls = $derived(siteSearch.urlsFor(subject));
  const topic = $derived(topicOf(media, franchise));
  const episodeCount = $derived(airedEpisodeCount(media) ?? media.episodes);

  const placed = $derived(search.releases.map((release) => placeRelease(release, topic)));
  const found = $derived.by(() => {
    const onTopic = placed.filter((candidate) => candidate.isOnTopic);
    return episode === undefined ? onTopic : releasesOfEpisode(onTopic, episode);
  });
  const doubtful = $derived.by(() => {
    const kept = new Set(found);
    return placed.filter((candidate) => !kept.has(candidate));
  });

  const inLanguage = (language: ReleaseLanguage) => (candidate: (typeof placed)[number]) => candidate.release.details.language === language;
  const counts = $derived(new Map(releaseLanguages.map(({ language }) => [language, found.filter(inLanguage(language)).length])));
  const shownLanguages = $derived(releaseLanguages.filter(({ language }) => language !== 'other' || (counts.get(language) ?? 0) > 0));

  // <-- Sans choix de ta part : VOSTFR, sinon multi-sous-titres, sinon anglais -->
  let chosenLanguage = $state<ReleaseLanguage | null>(null);
  const language = $derived(chosenLanguage ?? shownLanguages.find((shown) => counts.get(shown.language))?.language ?? 'french');
  const languageLabel = $derived(releaseLanguages.find((shown) => shown.language === language)?.label ?? '');
  const shownReleases = $derived(found.filter(inLanguage(language)));
  const shownDoubtful = $derived(doubtful.filter(inLanguage(language)));
  let isDoubtfulOpen = $state(false);

  const start = () => search.run(urls, [media.title.romaji, media.title.english, media.title.native].filter((title): title is string => Boolean(title)));

  onMount(() => {
    void start();
    return () => search.stop();
  });

  function searchAgain() {
    forgetReleases();
    void start();
  }
</script>

<PageHeader title={media.title.userPreferred} note={episode === undefined ? 'Toutes les pistes, les meilleures en haut' : `Sur la piste de l’épisode ${episode}`}>
  {#snippet actions()}
    {#if episode !== undefined}
      <a class="btn btn-secondary btn-sm" href="#{releasesPath(media.id)}"><Icon name="search" size={14} /> Chercher l’anime entier</a>
    {/if}
    <button class="btn btn-sm" type="button" disabled={search.progress !== null} title="Relire le site, même si les résultats sont encore en mémoire" onclick={searchAgain}>
      <Icon name="refresh" size={14} /> Relancer
    </button>
    <!-- La recherche de la langue affichée -->
    <a class="btn btn-ghost btn-sm" href={siteSearch.urlFor(subject, language)} target="_blank" rel="noopener noreferrer" title="Ouvrir la recherche « {languageLabel} » dans ton navigateur"><Icon name="external" size={14} /> Voir sur le site</a>
    <a class="btn btn-ghost btn-sm" href="#{mediaPath(media.id)}">Retour au dossier</a>
  {/snippet}
</PageHeader>

<!-- Une langue de sous-titres à la fois -->
<div class="languages" role="group" aria-label="Langue des sous-titres">
  {#each shownLanguages as { language: shown, label, hint } (shown)}
    <button class="chip" class:is-active={shown === language} type="button" aria-pressed={shown === language} title={hint} onclick={() => (chosenLanguage = shown)}>
      {label} <span class="count">{counts.get(shown)}</span>
    </button>
  {/each}
</div>

{#if search.progress}<SearchProgressBar progress={search.progress} readCount={search.releases.length} />{/if}
{#if search.error}
  <p class="problem" role="alert">{search.error} {search.releases.length ? 'La liste est donc incomplète.' : ''}</p>
{/if}

{#if shownReleases.length}
  <ReleaseGroups {media} placed={shownReleases} {episode} {episodeCount} isSingleWork={topic.isSingleWork} />
{:else if search.progress}
  <LoadingState label="Mashutan épluche les résultats…" />
{:else if found.length}
  <EmptyState title="Aucune piste ici" message="Rien en « {languageLabel} » : regarde dans les autres langues, juste au-dessus." />
{:else if !search.error}
  <EmptyState
    title="Aucune piste trouvée"
    message={episode === undefined
      ? 'Aucun fichier ne correspond à cet anime. Tu peux élargir les recherches dans les réglages.'
      : 'Aucun fichier pour cet épisode seul. Il est peut-être dans un batch : cherche l’anime entier.'}
  >
    {#if episode === undefined}
      <a class="btn btn-sm" href="#/settings">Réglages</a>
    {:else}
      <a class="btn btn-primary btn-sm" href="#{releasesPath(media.id)}">Chercher l’anime entier</a>
    {/if}
  </EmptyState>
{/if}

<!-- Les fichiers écartés restent consultables : un nom peut tromper Ruruka -->
{#if shownDoubtful.length}
  <button class="btn btn-ghost btn-sm" type="button" aria-expanded={isDoubtfulOpen} onclick={() => (isDoubtfulOpen = !isDoubtfulOpen)}>
    <span class="chevron" class:is-open={isDoubtfulOpen}><Icon name="chevronDown" size={14} /></span>
    {episode === undefined ? 'Autres saisons et doutes' : 'Autres épisodes et doutes'} ({shownDoubtful.length})
  </button>
  {#if isDoubtfulOpen}
    <p class="doubt-note">Autre saison, film, bonus, ou un nom qui ne colle pas tout à fait : vérifie avant de prendre.</p>
    <ReleaseGroups {media} placed={shownDoubtful} episodeCount={null} isSingleWork={false} />
  {/if}
{/if}

<style>
  .languages {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space2);
    margin-bottom: var(--space5);
  }

  .chip {
    cursor: pointer;
  }

  .count {
    font-family: var(--fontFile);
  }

  .problem {
    margin-bottom: var(--space5);
    color: var(--colorDanger);
    font-weight: 700;
  }

  .chevron {
    display: inline-flex;
    transition: transform 0.25s var(--easeSpring);
  }

  .chevron.is-open {
    transform: rotate(180deg);
  }

  .doubt-note {
    margin: var(--space3) 0 var(--space5);
    color: var(--textSoft);
    font-family: var(--fontHand);
    font-size: var(--fontSizeLg);
  }
</style>
