<script lang="ts">
  import type { ListEntry } from '../../api/types';
  import Icon from '../../components/Icon.svelte';
  import { formatListStatus, formatUserScore, statusColor } from '../../lib/format';
  import { mediaPath } from '../../lib/routes';
  import { session } from '../../state/session.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import { daysSince, formatDate, formatDays, periodOf, type Watcher } from './recap';
  import WatchersTable from './WatchersTable.svelte';

  interface Props {
    entry: ListEntry;
    watchers: Watcher[];
    /** Unix seconds of the viewer's last watched episode, for ongoing group watches. */
    lastWatchedAt: number | null;
    onedit: () => void;
  }

  let { entry, watchers, lastWatchedAt, onedit }: Props = $props();

  let isOpen = $state(false);

  const partners = $derived(watchers.filter((watcher) => !watcher.isViewer));
  const period = $derived(periodOf(entry));
  const isFinished = $derived(entry.status === 'COMPLETED');
  const isOngoing = $derived(entry.status === 'CURRENT' || entry.status === 'REPEATING' || entry.status === 'PAUSED');
  const total = $derived(entry.media.episodes);
  const scores = $derived(watchers.filter((watcher) => watcher.entry?.score));

  // <-- Un participant qui n'en est pas au même épisode a sans doute oublié de mettre sa liste à jour -->
  const outOfStep = $derived(
    isOngoing ? partners.filter((watcher) => watcher.entry && watcher.entry.status !== 'COMPLETED' && watcher.entry.progress !== entry.progress) : [],
  );
</script>

<!-- Fiche d'un visionnage à plusieurs -->
<article class="row card" class:is-open={isOpen}>
  <div class="summary">
    <a class="cover" href="#{mediaPath(entry.mediaId)}">
      <img src={entry.media.coverImage.medium} alt="" loading="lazy" />
    </a>

    <div class="main">
      <a class="title" href="#{mediaPath(entry.mediaId)}">{entry.media.title.userPreferred}</a>
      <div class="facts">
        <span class="status" style:--status={statusColor(entry.status)}>{formatListStatus(entry.status)}</span>
        <span class="counter">ép. {entry.progress}{total ? ` / ${total}` : ''}</span>
        {#if isFinished && period.start && period.end}
          <span>{formatDate(period.start)} → {formatDate(period.end)} · <strong>{formatDays(period.days ?? 1)}</strong></span>
        {:else if period.days}
          <span>Commencé il y a <strong>{formatDays(period.days)}</strong></span>
        {/if}
        {#if isOngoing && lastWatchedAt}
          {@const days = daysSince(lastWatchedAt)}
          <span class="last-watched">Dernier épisode {days === 0 ? 'aujourd’hui' : `il y a ${formatDays(days)}`}</span>
        {/if}
      </div>
      {#each outOfStep as watcher (watcher.key)}
        <p class="out-of-step">{watcher.name} en est à l’ép. {watcher.entry?.progress} sur AniList</p>
      {/each}
    </div>

    <div class="people">
      {#if partners.length}
        <div class="dots">
          {#each partners as watcher (watcher.key)}
            <PartnerDot name={watcher.name} avatarUrl={watcher.avatarUrl} detail={watcher.partner?.isOnAniList ? undefined : 'pas sur AniList'} />
          {/each}
        </div>
      {:else}
        <span class="faint nobody">Personne de noté</span>
      {/if}
      {#if scores.length}
        <div class="scores">
          {#each scores as watcher (watcher.key)}
            <span title={watcher.isViewer ? 'Ta note' : `Note de ${watcher.name}`}>
              <PartnerDot name={watcher.name} avatarUrl={watcher.avatarUrl} size={18} />
              {formatUserScore(watcher.entry?.score ?? 0, session.scoreFormat)}
            </span>
          {/each}
        </div>
      {/if}
    </div>

    <div class="actions">
      <button class="btn btn-ghost btn-sm" type="button" title="Choisir les participants" onclick={onedit}>
        <Icon name="users" size={14} /> {partners.length ? 'Modifier' : 'Ajouter'}
      </button>
      <button class="btn btn-ghost btn-sm btn-icon toggle" type="button" aria-expanded={isOpen} aria-label="Voir le détail" onclick={() => (isOpen = !isOpen)}>
        <Icon name="chevronDown" size={16} />
      </button>
    </div>
  </div>

  {#if isOpen}
    <div class="details">
      <WatchersTable {watchers} totalEpisodes={total} />
    </div>
  {/if}
</article>

<style>
  .row {
    padding: var(--space3) var(--space4);
    content-visibility: auto;
    contain-intrinsic-size: auto 96px;
  }

  .summary {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--space4);
  }

  .cover img {
    display: block;
    width: 48px;
    height: 68px;
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    object-fit: cover;
  }

  .title {
    font-family: var(--fontTitle);
    font-size: var(--fontSizeLg);
  }

  .title:hover {
    color: var(--textSoft);
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space1) var(--space4);
    margin-top: var(--space1);
    color: var(--textSoft);
    font-size: var(--fontSizeSm);
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 800;
  }

  .status::before {
    content: '';
    width: 9px;
    height: 9px;
    border: var(--outlineThin);
    border-radius: 50%;
    background: var(--status);
  }

  .counter {
    font-family: var(--fontFile);
  }

  .last-watched {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .out-of-step {
    margin-top: var(--space1);
    color: var(--colorWarning);
    font-size: var(--fontSizeXs);
    font-weight: 800;
  }

  .people {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space2);
  }

  .dots {
    display: flex;
  }

  .dots > :global(*:not(:first-child)) {
    margin-left: -6px;
  }

  .nobody {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .scores {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space2);
    font-family: var(--fontFile);
    font-size: var(--fontSizeSm);
  }

  .scores span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space1);
  }

  .toggle {
    transition: transform var(--transitionFast);
  }

  .is-open .toggle {
    transform: rotate(180deg);
  }

  .details {
    margin-top: var(--space3);
    overflow-x: auto;
  }
</style>
