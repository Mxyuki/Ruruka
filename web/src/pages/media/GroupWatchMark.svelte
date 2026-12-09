<script lang="ts">
  import Icon from '../../components/Icon.svelte';
</script>

<!-- Pastille : cet ami a vu l'anime avec toi -->
<span class="mark" title="Group watch avec toi" aria-label="Group watch avec toi">
  <Icon name="film" size={10} />
</span>

<style>
  .mark {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 18px;
    height: 18px;
    border: var(--outlineThin);
    border-radius: 50%;
    background: var(--colorStar);
    color: var(--textMain);
    transform: rotate(-8deg);
  }
</style>
