<script lang="ts">
  import Icon from '../../components/Icon.svelte';
  import { formatScoreOutOf, scoreScales } from '../../lib/format';
  import type { Partner } from '../../lib/groupWatchNote';
  import { mediaPath, userPath, userSectionPath } from '../../lib/routes';
  import { session } from '../../state/session.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import { formatDate, formatDays, formatWatchTime, type PersonStats } from './recap';

  interface Props {
    partner: Partner;
    avatarUrl: string | null;
    stats: PersonStats;
    onrename: () => void;
    oncrosscheck: () => void;
  }

  let { partner, avatarUrl, stats, onrename, oncrosscheck }: Props = $props();

  const scale = $derived(scoreScales[session.scoreFormat]);
  // <-- Les moyennes gardent une décimale, sauf sur 100 où l'entier suffit -->
  const formatMean = (value: number) => `${session.scoreFormat === 'POINT_100' ? Math.round(value) : value.toFixed(1)}/${scale.max}`;
  const agreement = $derived(stats.meanGap === null ? null : Math.max(0, Math.round(100 - (stats.meanGap / scale.max) * 100)));
</script>

<!-- Fiche d'un complice : tout ce que vous avez enquêté ensemble -->
<section class="sheet notebook-page">
  <span class="tape is-sky"></span>
  <header>
    <PartnerDot name={partner.name} {avatarUrl} size={64} />
    <div>
      <h2>{partner.name}</h2>
      {#if partner.isOnAniList}
        <p class="links">
          <a href="#{userPath(partner.name)}">Son profil</a> ·
          <a href="#{userSectionPath(partner.name, 'compare')}">Comparer nos carnets</a>
        </p>
      {:else}
        <p class="faint off">Pas sur AniList : ses notes et ses dates restent un mystère.</p>
      {/if}
    </div>
    <!-- Mise à jour du nom et croisement des carnets -->
    <div class="actions">
      <button class="btn btn-secondary btn-sm" type="button" onclick={onrename}>
        <Icon name="edit" size={13} /> {partner.isOnAniList ? 'Nouveau pseudo' : 'Relier à AniList'}
      </button>
      {#if partner.isOnAniList}
        <button class="btn btn-secondary btn-sm" type="button" onclick={oncrosscheck}>
          <Icon name="refresh" size={13} /> Croiser nos carnets
        </button>
      {/if}
    </div>
  </header>

  <div class="tallies">
    <div><strong>{stats.watchCount}</strong><span>group watch{stats.watchCount > 1 ? 's' : ''}</span></div>
    <div><strong>{stats.finishedCount}</strong><span>résolu{stats.finishedCount > 1 ? 's' : ''}</span></div>
    <div><strong>{stats.ongoingCount}</strong><span>en cours</span></div>
    <div><strong>{stats.episodeCount}</strong><span>épisodes ensemble</span></div>
    <div><strong>{stats.minutes ? formatWatchTime(stats.minutes) : '–'}</strong><span>passés ensemble</span></div>
  </div>

  <ul class="facts">
    {#if stats.firstStart}
      <li><Icon name="calendar" size={14} /> Premier group watch commencé le {formatDate(stats.firstStart)}</li>
    {/if}
    {#if stats.fastest}
      <li>
        <Icon name="star" size={14} /> Le plus rapide :
        <a href="#{mediaPath(stats.fastest.entry.mediaId)}">{stats.fastest.entry.media.title.userPreferred}</a> en {formatDays(stats.fastest.days)}
      </li>
    {/if}
    {#if stats.longest}
      <li>
        <Icon name="refresh" size={14} /> Le plus long :
        <a href="#{mediaPath(stats.longest.entry.mediaId)}">{stats.longest.entry.media.title.userPreferred}</a> en {formatDays(stats.longest.days)}
      </li>
    {/if}
  </ul>

  {#if stats.scored.length && stats.viewerMean !== null && stats.partnerMean !== null}
    <div class="scores">
      <h3 class="note-label">Vos notes sur {stats.scored.length} anime</h3>
      <p>
        Toi <strong class="counter">{formatMean(stats.viewerMean)}</strong> · {partner.name} <strong class="counter">{formatMean(stats.partnerMean)}</strong>
        {#if agreement !== null}· accord <strong class="counter">{agreement} %</strong>{/if}
        {#if stats.sameScoreCount}· même note sur {stats.sameScoreCount}{/if}
      </p>
      {#if stats.biggestGap}
        <p class="gap">
          Le plus gros désaccord :
          <a href="#{mediaPath(stats.biggestGap.entry.mediaId)}">{stats.biggestGap.entry.media.title.userPreferred}</a>
          (toi {formatScoreOutOf(stats.biggestGap.viewerScore, session.scoreFormat)}, {partner.name} {formatScoreOutOf(stats.biggestGap.partnerScore, session.scoreFormat)})
        </p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .sheet {
    margin-bottom: var(--space5);
    padding: var(--space5) var(--space5) var(--space4) 52px;
  }

  .tape {
    top: -10px;
    right: 40px;
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--space4);
    margin-bottom: var(--space4);
  }

  header > div:first-of-type {
    flex: 1;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space2);
  }

  h2 {
    font-family: var(--fontTitle);
    font-size: var(--fontSizeXl);
  }

  .links a {
    color: var(--textSoft);
    font-weight: 800;
  }

  .links a:hover {
    text-decoration: underline;
  }

  .off {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }

  .tallies {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space3);
    margin-bottom: var(--space4);
  }

  .tallies div {
    display: flex;
    flex-direction: column;
    min-width: 110px;
    padding: var(--space2) var(--space3);
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    background: var(--colorMilk);
  }

  .tallies strong {
    font-family: var(--fontTitle);
    font-size: var(--fontSizeLg);
  }

  .tallies span {
    color: var(--textSoft);
    font-size: var(--fontSizeXs);
    font-weight: 800;
  }

  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--space1);
    margin: 0 0 var(--space3);
    padding: 0;
    list-style: none;
  }

  .facts li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .facts a,
  .gap a {
    font-weight: 800;
  }

  .facts a:hover,
  .gap a:hover {
    color: var(--textSoft);
  }

  .counter {
    font-family: var(--fontFile);
  }

  .gap {
    margin-top: var(--space1);
    color: var(--textSoft);
  }
</style>
