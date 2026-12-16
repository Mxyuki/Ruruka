<script lang="ts">
  import { partnerKey } from '../../lib/groupWatchNote';
  import type { OtherCandidate } from './crossCheck';
  import PartnerDot from '../../components/PartnerDot.svelte';

  interface Props {
    candidates: OtherCandidate[];
    friendName: string;
    keptKeys: string[];
  }

  let { candidates, friendName, keptKeys = $bindable() }: Props = $props();

  function toggle(key: string) {
    keptKeys = keptKeys.includes(key) ? keptKeys.filter((other) => other !== key) : [...keptKeys, key];
  }
</script>

<!-- Les autres complices notés par l'ami -->
<p class="lead">
  {friendName} a aussi noté ces personnes sur ces anime : vous les avez sans doute vus ensemble. Garde celles à ajouter à tes notes.
</p>
<ul>
  {#each candidates as candidate (partnerKey(candidate.partner))}
    {@const key = partnerKey(candidate.partner)}
    <li>
      <label class:is-kept={keptKeys.includes(key)}>
        <input type="checkbox" checked={keptKeys.includes(key)} onchange={() => toggle(key)} />
        <PartnerDot name={candidate.partner.name} avatarUrl={null} size={24} />
        <span class="name">{candidate.partner.isOnAniList ? `@${candidate.partner.name}` : candidate.partner.name}</span>
        <span class="faint count">sur {candidate.count} anime</span>
      </label>
    </li>
  {/each}
</ul>

<style>
  .lead {
    margin-bottom: var(--space3);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space1);
    max-height: 320px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space2);
    padding: 4px var(--space2);
    border: var(--outlineThin);
    border-radius: var(--radiusPill);
    cursor: pointer;
  }

  label.is-kept {
    background: var(--colorBlond);
  }

  .name {
    flex: 1;
    font-weight: 800;
  }

  .count {
    font-size: var(--fontSizeXs);
  }
</style>
