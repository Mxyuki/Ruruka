import { backgroundRequestsPerMinute, estimateBackgroundMs } from '../api/client';

/** About how long a bulk update takes, in French: AniList counts each entry it changes as one request. */
export function formatBulkTime(requestCount: number): string {
  const seconds = Math.max(1, Math.round(estimateBackgroundMs(requestCount) / 1000));
  if (seconds < 60) return `environ ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `environ ${minutes} min ${rest} s` : `environ ${minutes} min`;
}

/** Why it takes that long, in French; `unit` is what changes, such as « note ». */
export const bulkPaceNote = (unit: string) => `AniList compte chaque ${unit} comme une requête et Ruruka en envoie au plus ${backgroundRequestsPerMinute()} par minute.`;
