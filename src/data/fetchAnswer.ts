// A fetch that cannot wait for ever, used by the page's loads of the shipped data files (world.ts, us.ts). The service
// worker has its own, pwa-kit/worker-guard's (../sw.ts).

/** How long the network may take to BEGIN an answer (its headers) before the request is given up: a fetch
 * that never answers leaves a screen loading (mw-mr4xgrw.141). */
export const ANSWER_LIMIT_MS = 30_000;

/** `fetch`, failing as a failed fetch does when no answer has begun within ANSWER_LIMIT_MS. The limit ends
 * with the headers and never touches the body: a big file on a slow line must still finish. */
export async function fetchAnswer(input: Request | string, init?: RequestInit, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), ANSWER_LIMIT_MS);
  try {
    return await fetchImpl(input, { ...init, signal: giveUp.signal });
  } finally {
    clearTimeout(timer);
  }
}
