<script lang="ts">
  interface Props {
    name: string;
    avatarUrl: string | null;
    size?: number;
    /** Shown on hover after the name. */
    detail?: string;
  }

  let { name, avatarUrl, size = 28, detail }: Props = $props();

  const tints = ['var(--colorStrawberry)', 'var(--colorSky)', 'var(--colorStar)', 'var(--colorLilac)', 'var(--colorMauve)'];
  const tint = $derived(tints[[...name].reduce((sum, character) => sum + character.charCodeAt(0), 0) % tints.length]);
</script>

<!-- Pastille d'un participant : son avatar AniList, sinon son initiale -->
<span class="dot" style:--size="{size}px" style:--tint={tint} title={detail ? `${name} · ${detail}` : name}>
  {#if avatarUrl}
    <img src={avatarUrl} alt={name} loading="lazy" />
  {:else}
    <span aria-label={name}>{name.charAt(0).toUpperCase()}</span>
  {/if}
</span>

<style>
  .dot {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: var(--size);
    height: var(--size);
    overflow: hidden;
    border: var(--outlineThin);
    border-radius: 50%;
    background: var(--tint);
    font-family: var(--fontTitle);
    font-size: calc(var(--size) * 0.45);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
