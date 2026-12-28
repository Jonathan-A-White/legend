// The service worker's two guarded fetches (pwa-kit/worker-guard, used by src/sw.ts) each wait ANSWER_LIMIT_MS at most for the answer
// to BEGIN: a request that never answers keeps the old worker busy, and the new version waits for it
// (mw-mr4xgrw.120). The limit is on the headers only, so a slow body is served whole.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { healPrecache, serveAsset } from 'pwa-kit/worker-guard';
import { CSS_URL, fakeCaches, html, js, JS_URL, silence, slowBody, STYLE } from '../support/fake-precache';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a network answer that does not begin', () => {
  it('serveAsset gives up after 30 s, as a failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => silence(init)));

    let outcome = 'waiting';
    void serveAsset(new Request(CSS_URL), fakeCaches({}).storage).then(
      () => (outcome = 'answered'),
      () => (outcome = 'failed'),
    );
    await vi.advanceTimersByTimeAsync(29_999);
    expect(outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('failed');
  });

  it('healPrecache gives up that file after 30 s and goes on to the next', async () => {
    const fake = fakeCaches({ [CSS_URL]: html(), [JS_URL]: html() });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => (url === CSS_URL ? silence(init) : js())),
    );

    let healed = false;
    void healPrecache(fake.storage).then(() => (healed = true));
    await vi.advanceTimersByTimeAsync(29_999);
    expect(healed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(healed).toBe(true);
    expect(fake.store.get(CSS_URL)?.headers.get('Content-Type')).toBe('text/html'); // still there, unchanged
    expect(fake.store.get(JS_URL)?.headers.get('Content-Type')).toBe('text/javascript');
  });
});

describe('a file the precache does not hold', () => {
  // The guard writes an answer back only when its type fits the key, so the network here answers x.css as a
  // script: the one answer that would be written over y.js were y.js handed to serveAsset as x.css's key.
  it('serveAsset leaves the other entries unchanged', async () => {
    const fake = fakeCaches({ [JS_URL]: js() });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not y.js', { headers: { 'Content-Type': 'text/javascript' } })),
    );

    await serveAsset(new Request(CSS_URL), fake.storage);

    await expect(fake.store.get(JS_URL)!.text()).resolves.toBe('export {}');
  });
});

describe('a network answer whose headers came in time', () => {
  it('serveAsset serves the file whole, however slow its body is', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => slowBody(120_000, init)));

    const answer = await serveAsset(new Request(CSS_URL), fakeCaches({}).storage);
    const text = answer.text();
    text.catch(() => {});
    await vi.advanceTimersByTimeAsync(120_000);

    await expect(text).resolves.toBe(STYLE);
  });

  it('healPrecache keeps the file whole, however slow its body is', async () => {
    const fake = fakeCaches({ [CSS_URL]: html() });
    vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => slowBody(120_000, init)));

    await healPrecache(fake.storage);
    const text = fake.store.get(CSS_URL)!.text();
    text.catch(() => {});
    await vi.advanceTimersByTimeAsync(120_000);

    await expect(text).resolves.toBe(STYLE);
  });
});
