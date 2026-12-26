// The waits the kits own must end when the server stays silent: the licence check's reads of WhatsOnChain
// (bsv-kit) and the load of the waiting build's changelog, which decides 'Update ready' (pwa-kit).
import { fetchChangelog } from 'pwa-kit/whats-new';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLicenceStatus } from '../../src/services/licenceCheck';
import { HOLDER_PUB, ISSUER_PUB } from '../support/licence-chain';

/** A server that never answers; like the real fetch it rejects only when the request is aborted. */
const silentFetch = vi.fn(
  (_input: unknown, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }),
);

/** How `wait` stands after `ms` of silence: still 'waiting', 'answered', or the words it gave up with. */
async function standingAfter(wait: Promise<unknown>, ms: number): Promise<string> {
  let standing = 'waiting';
  void wait.then(
    () => (standing = 'answered'),
    (error: unknown) => (standing = error instanceof Error ? error.message : String(error)),
  );
  await vi.advanceTimersByTimeAsync(ms);
  return standing;
}

describe('a silent server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('fetch', silentFetch);
    silentFetch.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not leave the licence check waiting for ever', async () => {
    const check = fetchLicenceStatus(HOLDER_PUB, { issuer: ISSUER_PUB, txCache: { get: async () => undefined, set: async () => {} } });
    expect(await standingAfter(check, 31_000)).toBe('WhatsOnChain did not answer within 30 seconds.');
    expect(silentFetch).toHaveBeenCalled();
  });

  it('does not leave the waiting build unjudged for ever: the changelog load gives up', async () => {
    expect(await standingAfter(fetchChangelog('/'), 11_000)).toBe('/changelog.json: no answer within 10 s');
  });
});
