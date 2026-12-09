import { estimateBackgroundMs } from '../../api/client';

/** About how long rewriting `noteCount` notes takes through AniList's spaced-out queue, in French. */
export function formatRewriteTime(noteCount: number): string {
  const seconds = Math.max(1, Math.round(estimateBackgroundMs(noteCount) / 1000));
  if (seconds < 60) return `environ ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `environ ${minutes} min ${rest} s` : `environ ${minutes} min`;
}
