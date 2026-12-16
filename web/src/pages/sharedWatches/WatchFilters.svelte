<script lang="ts">
  import PartnerDot from '../../components/PartnerDot.svelte';
  import type { PersonChoice, StatusFilter, WatchSort } from './watchList';

  interface Props {
    people: PersonChoice[];
    statusCounts: Record<StatusFilter, number>;
    selectedKeys: string[];
    status: StatusFilter;
    sort: WatchSort;
    search: string;
  }

  let { people, statusCounts, selectedKeys = $bindable(), status = $bindable(), sort = $bindable(), search = $bindable() }: Props = $props();

  /** Past this many people, a name filter narrows the chips. */
  const personFilterFrom = 12;

  let personSearch = $state('');

  const statusLabels: [StatusFilter, string][] = [
    ['all', 'Tous'],
    ['ongoing', 'En cours'],
    ['finished', 'Résolus'],
    ['other', 'Prévus ou abandonnés'],
  ];
  const sortLabels: [WatchSort, string][] = [
    ['status', 'Par statut'],
    ['recent', 'Plus récents'],
    ['start', 'Date de début'],
    ['days', 'Plus longs'],
    ['title', 'Titre'],
  ];

  const shownPeople = $derived(people.filter((person) => person.partner.name.toLowerCase().includes(personSearch.trim().toLowerCase())));

  function togglePerson(key: string) {
    selectedKeys = selectedKeys.includes(key) ? selectedKeys.filter((other) => other !== key) : [...selectedKeys, key];
  }
</script>

<!-- Filtres : avec qui, où en est l'enquête, dans quel ordre -->
<div class="filters">
  <div class="line">
    {#each statusLabels as [value, label] (value)}
      <button class="chip" class:is-active={status === value} type="button" onclick={() => (status = value)}>
        {label} <span class="faint">{statusCounts[value]}</span>
      </button>
    {/each}
    <input class="input search" type="search" placeholder="Chercher un titre…" bind:value={search} />
    <select class="select" bind:value={sort} aria-label="Trier">
      {#each sortLabels as [value, label] (value)}<option {value}>{label}</option>{/each}
    </select>
  </div>

  {#if people.length}
    <div class="line people">
      <span class="field-label">Avec</span>
      {#if people.length >= personFilterFrom}
        <input class="input person-search" type="search" placeholder="Un nom…" bind:value={personSearch} />
      {/if}
      {#each shownPeople as person (person.key)}
        <button class="chip person" class:is-active={selectedKeys.includes(person.key)} type="button" onclick={() => togglePerson(person.key)}>
          <PartnerDot name={person.partner.name} avatarUrl={person.avatarUrl} size={20} />
          {person.partner.name} <span class="faint">{person.count}</span>
        </button>
      {/each}
      {#if selectedKeys.length}
        <button class="btn btn-ghost btn-sm" type="button" onclick={() => (selectedKeys = [])}>Tout le monde</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .filters {
    display: flex;
    flex-direction: column;
    gap: var(--space3);
    margin-bottom: var(--space5);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space2);
  }

  .search {
    flex: 1;
    min-width: 180px;
    max-width: 300px;
    margin-left: auto;
  }

  .people .field-label {
    margin: 0 var(--space1) 0 0;
  }

  .person {
    padding-left: 4px;
  }

  .person-search {
    width: 140px;
  }
</style>
