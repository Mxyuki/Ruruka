<script lang="ts">
  import { rateLimit } from '../state/rateLimit.svelte';

  let now = $state(Date.now());

  // <-- Le compte à rebours n'avance que pendant la pause -->
  $effect(() => {
    if (rateLimit.resumeAt === null) return;
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const secondsLeft = $derived(rateLimit.resumeAt === null ? 0 : Math.max(1, Math.ceil((rateLimit.resumeAt - now) / 1000)));
</script>

<!-- Bulle de Mashutan pendant la pause imposée par AniList -->
{#if rateLimit.resumeAt !== null}
  <div class="pause" role="status">
    <p>AniList limite le nombre de requêtes par minute : on patiente, reprise dans <span class="counter">{secondsLeft} s</span>.</p>
    <small>— Mashutan</small>
  </div>
{/if}

<style>
  .pause {
    position: fixed;
    bottom: var(--space5);
    left: 50%;
    z-index: 99;
    max-width: 420px;
    padding: var(--space2) var(--space4);
    border: var(--outline);
    border-radius: var(--radiusSticker);
    background: var(--colorBlond);
    box-shadow: var(--stickerShadow);
    font-size: var(--fontSizeSm);
    font-weight: 700;
    transform: translateX(-50%) rotate(-1deg);
  }

  .counter {
    font-family: var(--fontFile);
  }

  small {
    font-family: var(--fontHand);
    font-size: var(--fontSizeMd);
  }
</style>
