<script lang="ts">
  import { formatListStatus, formatUserScore, statusColor } from '../../lib/format';
  import { userPath } from '../../lib/routes';
  import { session } from '../../state/session.svelte';
  import PartnerDot from '../../components/PartnerDot.svelte';
  import { formatDate, formatDays, periodOf, type Watcher } from './recap';

  interface Props {
    watchers: Watcher[];
    totalEpisodes: number | null;
  }

  let { watchers, totalEpisodes }: Props = $props();

  const absenceLabels: Record<NonNullable<Watcher['absence']>, string> = {
    offAniList: 'Pas sur AniList',
    loading: 'On ouvre son carnet…',
    notListed: 'Pas dans sa liste (ou en privé)',
    failed: 'Introuvable sur AniList',
  };
</script>

<!-- Le dossier de chacun : statut, progression, note et dates -->
<table>
  <thead>
    <tr>
      <th>Détective</th>
      <th>Statut</th>
      <th>Progression</th>
      <th>Note</th>
      <th>Début</th>
      <th>Fin</th>
      <th>Durée</th>
    </tr>
  </thead>
  <tbody>
    {#each watchers as watcher (watcher.key)}
      {@const period = watcher.entry ? periodOf(watcher.entry) : null}
      <tr>
        <td class="who">
          <PartnerDot name={watcher.name} avatarUrl={watcher.avatarUrl} size={24} />
          {#if watcher.partner?.isOnAniList}
            <a href="#{userPath(watcher.name)}">{watcher.name}</a>
          {:else}
            {watcher.isViewer ? 'Toi' : watcher.name}
          {/if}
        </td>
        {#if watcher.entry && period}
          <td><span class="status" style:--status={statusColor(watcher.entry.status)}>{formatListStatus(watcher.entry.status)}</span></td>
          <td class="counter">{watcher.entry.progress}{totalEpisodes ? ` / ${totalEpisodes}` : ''}</td>
          <td class="counter">{watcher.entry.score ? formatUserScore(watcher.entry.score, session.scoreFormat) : '–'}</td>
          <td>{period.start ? formatDate(period.start) : '–'}</td>
          <td>{period.end ? formatDate(period.end) : '–'}</td>
          <td>{period.days ? formatDays(period.days) : '–'}</td>
        {:else}
          <td class="absence" colspan="6">{watcher.absence ? absenceLabels[watcher.absence] : ''}</td>
        {/if}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fontSizeSm);
  }

  th {
    padding: var(--space1) var(--space2);
    color: var(--textSoft);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
    font-weight: 400;
    text-align: left;
  }

  td {
    padding: var(--space1) var(--space2);
    border-top: 1.5px dashed var(--colorLine);
    white-space: nowrap;
  }

  .who {
    display: flex;
    align-items: center;
    gap: var(--space2);
    font-weight: 800;
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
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

  .absence {
    color: var(--textFaint);
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
