import { backgroundRequestsPerMinute, estimateBackgroundMs } from '../../api/client';

/** About how long rewriting `noteCount` notes takes, in French: AniList counts each saved note as one request. */
export function formatRewriteTime(noteCount: number): string {
  const seconds = Math.max(1, Math.round(estimateBackgroundMs(noteCount) / 1000));
  if (seconds < 60) return `environ ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `environ ${minutes} min ${rest} s` : `environ ${minutes} min`;
}

/** Why it takes that long, in French. */
export const rewritePaceNote = () => `AniList compte chaque note comme une requête et Ruruka en envoie au plus ${backgroundRequestsPerMinute()} par minute.`;
