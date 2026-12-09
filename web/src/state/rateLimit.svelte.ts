import { onRateLimitPause } from '../api/client';

class RateLimitStore {
  /** When requests resume (Unix ms) while Ruruka waits for AniList's per-minute limit; null otherwise. */
  resumeAt = $state<number | null>(null);

  constructor() {
    onRateLimitPause((resumeAt) => (this.resumeAt = resumeAt));
  }
}

export const rateLimit = new RateLimitStore();
