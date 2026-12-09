<script lang="ts">
  import { untrack } from 'svelte';
  import type { ListEntry, MediaSummary } from '../../api/types';
  import Modal from '../../components/Modal.svelte';
  import NumberStepper from '../../components/NumberStepper.svelte';
  import type { CalendarEvent, CalendarEventAnime } from '../../lib/bridge';
  import { mediaList } from '../../state/mediaList.svelte';
  import { sharedWatches } from '../../state/sharedWatches.svelte';
  import { toasts } from '../../state/toasts.svelte';
  import AnimePicker from './AnimePicker.svelte';
  import { calendar } from './calendar.svelte';
  import { episodesForOccurrence, formatEpisodes } from './calendarDates';
  import EventPartners from './EventPartners.svelte';
  import GroupWatchPicks from './GroupWatchPicks.svelte';
  import RepeatFields from './RepeatFields.svelte';

  interface Props {
    /** The event to change; null creates one on `date`. */
    event: CalendarEvent | null;
    date: string;
    onclose: () => void;
  }

  let { event, date, onclose }: Props = $props();

  // <-- Le formulaire vit le temps d'une ouverture : on part des valeurs reçues -->
  const initial = untrack(() => event);
  let title = $state(initial?.title ?? '');
  let eventDate = $state(initial?.date ?? untrack(() => date));
  let time = $state(initial?.time ?? '');
  let notes = $state(initial?.notes ?? '');
  let repeatCount = $state(initial?.repeatCount ?? 1);
  let repeatEveryDays = $state(initial?.repeatEveryDays ?? 7);
  let anime = $state.raw<CalendarEventAnime | null>(initial?.anime ?? null);
  let partners = $state<string[]>(initial?.partners ?? []);
  let isSaving = $state(false);
  let error = $state<string | null>(null);

  // <-- Le rythme s'arrête avec l'anime : on annonce la dernière séance qui a encore des épisodes -->
  const paceSummary = $derived.by(() => {
    const sessions = Array.from({ length: repeatCount }, (_, index) => index);
    const firstRange = episodesForOccurrence(anime, 0);
    const lastSession = sessions.findLast((index) => episodesForOccurrence(anime, index)) ?? 0;
    const lastRange = episodesForOccurrence(anime, lastSession);
    if (!firstRange || !lastRange) return '';
    if (lastSession === 0) return `Séance 1 : ${formatEpisodes(firstRange)}.`;
    const pace = `Séance 1 : ${formatEpisodes(firstRange)}. Séance ${lastSession + 1} : ${formatEpisodes(lastRange)}.`;
    return lastSession < repeatCount - 1 ? `${pace} L’anime sera fini à ce moment-là.` : pace;
  });

  // <-- Un group watch apporte ses participants, notés dans sa note AniList -->
  function attachGroupWatch(entry: ListEntry) {
    attach(entry.media);
    if (partners.length) return;
    partners = sharedWatches.partnersOf(entry).map((partner) => (partner.isOnAniList ? `@${partner.name}` : partner.name));
  }

  function attach(media: MediaSummary) {
    error = null;
    const nextEpisode = (mediaList.entryFor(media.id)?.progress ?? 0) + 1;
    anime = {
      mediaId: media.id,
      title: media.title.userPreferred,
      coverUrl: media.coverImage.medium,
      totalEpisodes: media.episodes,
      firstEpisode: Math.min(nextEpisode, media.episodes ?? nextEpisode),
      episodesPerSession: 1,
    };
  }

  function changeAnime(changes: Partial<CalendarEventAnime>) {
    if (anime) anime = { ...anime, ...changes };
  }

  async function save(submit: SubmitEvent) {
    submit.preventDefault();
    const eventTitle = title.trim() || anime?.title.trim() || '';
    if (!eventTitle) {
      error = 'Donne un titre à ton événement, ou attache-lui un anime.';
      return;
    }
    if (!eventDate) {
      error = 'Choisis le jour de ton événement.';
      return;
    }
    isSaving = true;
    error = null;
    try {
      await calendar.saveEvent({
        id: initial?.id ?? crypto.randomUUID(),
        title: eventTitle,
        date: eventDate,
        time: time || null,
        notes: notes.trim(),
        repeatCount,
        repeatEveryDays: repeatCount > 1 ? repeatEveryDays : 7,
        anime,
        partners: partners.length ? partners : null,
      });
      toasts.success(initial ? 'Événement modifié !' : 'Événement noté dans le carnet !');
      onclose();
    } catch (saveError) {
      toasts.error(saveError, 'Impossible d’enregistrer cet événement');
    } finally {
      isSaving = false;
    }
  }
</script>

<Modal open title={initial ? 'Modifier l’événement' : 'Nouvel événement'} width="600px" {onclose}>
  <form id="calendar-event" onsubmit={save} oninput={() => (error = null)}>
    <label>
      <span class="field-label">Titre</span>
      <input class="input" type="text" maxlength="200" placeholder="Soirée rattrapage" bind:value={title} />
    </label>

    <div class="row">
      <label>
        <span class="field-label">Jour</span>
        <input class="input" type="date" bind:value={eventDate} />
      </label>
      <label>
        <span class="field-label">Heure (facultatif)</span>
        <input class="input" type="time" bind:value={time} />
      </label>
    </div>

    <RepeatFields {eventDate} bind:repeatCount bind:repeatEveryDays />

    <label>
      <span class="field-label">Notes</span>
      <textarea class="input" rows="3" maxlength="4000" bind:value={notes}></textarea>
    </label>

    <div>
      <span class="field-label">Anime attaché (facultatif)</span>
      {#if anime}
        <div class="attached">
          <img src={anime.coverUrl} alt="" width="40" height="56" />
          <span class="anime-title">{anime.title}</span>
          <button class="btn btn-ghost btn-sm" type="button" onclick={() => (anime = null)}>Retirer</button>
        </div>
        <div class="row pace">
          <div>
            <span class="field-label">À partir de l'épisode</span>
            <NumberStepper label="À partir de l'épisode" min={1} max={anime.totalEpisodes} value={anime.firstEpisode} onchange={(firstEpisode) => changeAnime({ firstEpisode })} />
          </div>
          <div>
            <span class="field-label">Épisodes par séance</span>
            <NumberStepper label="Épisodes par séance" max={anime.totalEpisodes} value={anime.episodesPerSession} onchange={(episodesPerSession) => changeAnime({ episodesPerSession })} />
          </div>
        </div>
        <p class="hint">{paceSummary || 'Sans objectif d’épisodes : l’anime est juste rattaché à l’événement.'}</p>
      {:else}
        <GroupWatchPicks onpick={attachGroupWatch} />
        <AnimePicker onpick={attach} />
      {/if}
    </div>

    <div>
      <span class="field-label">Avec qui (facultatif)</span>
      <EventPartners bind:partners />
    </div>

    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </form>

  {#snippet footer()}
    <button class="btn" type="button" onclick={onclose}>Annuler</button>
    <button class="btn btn-primary" type="submit" form="calendar-event" disabled={isSaving}>
      {initial ? 'Enregistrer les modifications' : 'Ajouter au calendrier'}
    </button>
  {/snippet}
</Modal>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--space4);
  }

  label {
    display: block;
  }

  .input {
    width: 100%;
  }

  textarea {
    resize: vertical;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space4);
  }

  .row > * {
    flex: 1 1 200px;
  }

  .hint {
    color: var(--textSoft);
    font-size: var(--fontSizeSm);
  }

  .attached {
    display: flex;
    align-items: center;
    gap: var(--space3);
  }

  .attached img {
    flex-shrink: 0;
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    object-fit: cover;
  }

  .anime-title {
    flex: 1;
    min-width: 0;
    font-weight: 800;
  }

  .pace {
    margin: var(--space3) 0 var(--space2);
  }

  .error {
    color: var(--colorDanger);
    font-weight: 700;
  }
</style>
