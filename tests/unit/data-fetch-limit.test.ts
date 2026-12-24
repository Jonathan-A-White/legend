// The page's loads of the world files (src/data/world.ts) and the US files (src/data/us.ts) each wait 30 s at most for
// the answer to BEGIN: on a visit the worker does not yet control, a request that never answers would leave the screen
// loading for good (mw-mr4xgrw.141). The limit is on the headers only, so a slow body still gives the whole data.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadQuarters } from '../../src/data/us';
import { forgetWorldData, loadCountries } from '../../src/data/world';
import { silence, slowBody } from '../support/fake-precache';

const DATA = { names: { US: { name: 'United States' } } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  forgetWorldData();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each([
  ['src/data/world.ts', loadCountries],
  ['src/data/us.ts', () => loadQuarters()],
] as [string, () => Promise<unknown>][])('the loader of %s', (_, load) => {
  it('gives up after 30 s on a fetch that never answers', async () => {
    vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => silence(init)));

    let outcome = 'waiting';
    void load().then(
      () => (outcome = 'loaded'),
      () => (outcome = 'failed'),
    );
    await vi.advanceTimersByTimeAsync(29_999);
    expect(outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('failed');
  });

  it('gives the whole data when the headers came in time, however slow the body is', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => slowBody(120_000, init, JSON.stringify(DATA))));

    const loading = load();
    loading.catch(() => {});
    await vi.advanceTimersByTimeAsync(120_000);

    await expect(loading).resolves.toEqual(DATA);
  });
});

describe('loadCountries after a load was given up', () => {
  it('fetches again on the next call', async () => {
    const fetchImpl = vi.fn((_: unknown, init?: RequestInit) => silence(init));
    vi.stubGlobal('fetch', fetchImpl);

    const first = expect(loadCountries()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(30_000);
    await first;

    fetchImpl.mockImplementation(async () => new Response(JSON.stringify(DATA)));
    await expect(loadCountries()).resolves.toEqual(DATA);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
