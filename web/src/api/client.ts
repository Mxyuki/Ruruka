const apiUrl = 'https://graphql.anilist.co';
const requestTimeoutMs = 20_000;
const windowMs = 60_000;

// <-- AniList annonce sa limite dans X-RateLimit-Limit (30 par minute fin 2026) : on la suit au lieu de la deviner -->
let requestLimit = 30;
/** Requests kept free for the person's own clicks while bulk work runs. */
const backgroundHeadroom = 6;
/** Waits shorter than this aren't announced, to avoid flicker. */
const announcedWaitMs = 1500;

export class AniListError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }

  get isUnauthorized(): boolean {
    return this.status === 401 || /invalid token/i.test(this.message);
  }
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

interface GraphQLError {
  message: string;
  status?: number;
}

interface GraphQLResponse<T> {
  data: T | null;
  errors?: GraphQLError[];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// <-- Fenêtre glissante des requêtes envoyées : on attend une place au lieu de se faire refuser -->
const sentAt: number[] = [];
let pausedUntil = 0;
let announcedResumeAt: number | null = null;
const pauseListeners = new Set<(resumeAt: number | null) => void>();

/** Called with the time (Unix ms) requests resume while Ruruka waits for AniList's limit, then with null. */
export function onRateLimitPause(listener: (resumeAt: number | null) => void): () => void {
  pauseListeners.add(listener);
  return () => pauseListeners.delete(listener);
}

function announcePause(resumeAt: number | null): void {
  if (resumeAt === announcedResumeAt) return;
  announcedResumeAt = resumeAt;
  for (const listener of pauseListeners) listener(resumeAt);
}

// <-- AniList compte chaque champ racine comme une requête : 10 alias dans un envoi en coûtent 10 -->
const costs = new Map<string, number>();

/** How many requests AniList counts for this document: its root fields, each with its own selection. */
export function requestCost(query: string): number {
  const known = costs.get(query);
  if (known) return known;
  let braceDepth = 0;
  let parenDepth = 0;
  let cost = 0;
  for (const character of query) {
    if (character === '(') parenDepth++;
    else if (character === ')') parenDepth--;
    else if (character === '{' && parenDepth === 0) {
      braceDepth++;
      if (braceDepth === 2) cost++;
    } else if (character === '}' && parenDepth === 0) braceDepth--;
  }
  costs.set(query, Math.max(1, cost));
  return Math.max(1, cost);
}

async function waitForSlot(cost: number, isBackground: boolean): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (sentAt.length && sentAt[0]! <= now - windowMs) sentAt.shift();
    const allowed = Math.max(1, requestLimit - (isBackground ? backgroundHeadroom : 1));
    const needed = Math.min(cost, allowed);
    let resumeAt = pausedUntil > now ? pausedUntil : 0;
    if (sentAt.length + needed > allowed) resumeAt = Math.max(resumeAt, sentAt[sentAt.length + needed - allowed - 1]! + windowMs);
    if (!resumeAt) {
      for (let index = 0; index < cost; index++) sentAt.push(now);
      announcePause(null);
      return;
    }
    if (resumeAt - now >= announcedWaitMs) announcePause(resumeAt);
    await wait(resumeAt - now);
  }
}

// <-- Le serveur peut avoir compté plus que nous (autre appli, requêtes d'avant le démarrage) : on se cale sur lui -->
function followServerCount(response: Response): void {
  const limit = Number(response.headers.get('X-RateLimit-Limit'));
  if (limit > 0) requestLimit = limit;
  const remaining = response.headers.get('X-RateLimit-Remaining');
  if (remaining === null) return;
  const now = Date.now();
  const missing = requestLimit - Number(remaining) - sentAt.length;
  for (let index = 0; index < missing; index++) sentAt.push(now);
}

async function send<T>(query: string, variables: Record<string, unknown>, isBackground: boolean): Promise<GraphQLResponse<T>> {
  const cost = requestCost(query);
  for (let attempt = 0; ; attempt++) {
    await waitForSlot(cost, isBackground);
    let response: Response;
    try {
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') throw new AniListError('AniList met trop de temps à répondre.', 0);
      // <-- Un refus pour trop de requêtes (429) arrive sans en-têtes CORS : WebView2 n'y voit qu'une erreur réseau. On patiente une minute, une fois -->
      pausedUntil = Date.now() + windowMs;
      if (attempt === 0) continue;
      throw new AniListError('AniList ne répond pas : hors ligne, ou trop de requêtes d’un coup. Réessaie dans une minute.', 0);
    }
    followServerCount(response);
    if (response.status === 429 && attempt === 0) {
      pausedUntil = Date.now() + (Number(response.headers.get('Retry-After')) || 60) * 1000;
      continue;
    }
    const body = (await response.json().catch(() => null)) as GraphQLResponse<T> | null;
    if (!body?.data) {
      const firstError = body?.errors?.[0];
      throw new AniListError(firstError?.message ?? `AniList request failed (${response.status})`, firstError?.status ?? response.status);
    }
    return body;
  }
}

function throwFirstError<T>(body: GraphQLResponse<T>): T {
  const firstError = body.errors?.[0];
  if (firstError) throw new AniListError(firstError.message, firstError.status ?? 0);
  return body.data!;
}

export async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  return throwFirstError(await send<T>(query, variables, false));
}

// <-- Le travail de fond passe un par un, espacé, et laisse de la place aux clics : AniList limite aussi les rafales -->
const spacingPerRequestMs = () => windowMs / Math.max(1, requestLimit - backgroundHeadroom);
let backgroundQueue: Promise<unknown> = Promise.resolve();

function inBackgroundQueue<T>(query: string, load: () => Promise<T>): Promise<T> {
  const request = backgroundQueue.then(load);
  backgroundQueue = request.catch(() => undefined).then(() => wait(requestCost(query) * spacingPerRequestMs()));
  return request;
}

/**
 * Resolves when the background queue is free, or as soon as `signal` aborts. Bulk work prepares each request
 * after this wait, so what the person changed meanwhile is taken into account.
 */
export function backgroundTurn(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    void backgroundQueue.then(() => resolve());
    signal?.addEventListener('abort', () => resolve(), { once: true });
  });
}

/** Like `gql`, but queued and spaced out, leaving room for the person's own requests: for bulk work such as library matching. */
export function gqlBackground<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  return inBackgroundQueue(query, async () => throwFirstError(await send<T>(query, variables, true)));
}

/**
 * For aliased batches: the fields that worked, the failed ones left null (AniList answers a missing user
 * or a refused save with `null` there). Throws only when nothing came back. Queued like `gqlBackground`
 * unless `priority` is 'now'.
 */
export function gqlBatch<T>(
  query: string,
  variables: Record<string, unknown> = {},
  priority: 'now' | 'background' = 'background',
): Promise<{ data: T; firstError: string | null }> {
  const load = async () => {
    const body = await send<T>(query, variables, priority === 'background');
    return { data: body.data!, firstError: body.errors?.[0]?.message ?? null };
  };
  return priority === 'background' ? inBackgroundQueue(query, load) : load();
}

/** Rough time, in milliseconds, for background work AniList counts as `requestCount` requests, at its current limit. */
export const estimateBackgroundMs = (requestCount: number) => requestCount * spacingPerRequestMs() + 1000;

/** How many requests AniList lets background work make per minute now. */
export const backgroundRequestsPerMinute = () => Math.max(1, requestLimit - backgroundHeadroom);
