// @vitest-environment node
// The service worker itself (src/sw.ts, with the real Workbox) in a made-up worker scope. Workbox's own precache
// fetches, at install and for a precached file that is missing from its cache (the app page included), are given
// 30 s for an answer to BEGIN: one that never answers keeps the worker busy, and a new version waits behind it
// (mw-mr4xgrw.140). The limit is on the headers only, so a slow body is served whole.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { keysFor, silence, slowBody } from '../support/fake-precache';

const ORIGIN = 'https://legend.test';
const PAGE = '<!doctype html><title>Legend</title>';
const FILES = ['index.html', 'assets/x.css', 'assets/y.js'];
const CONTENT_TYPE: Record<string, string> = { html: 'text/html', css: 'text/css', js: 'text/javascript' };

/** What the worker's caches hold, by URL. */
const cached = new Map<string, Response>();
const urlOf = (key: Request | string) => (typeof key === 'string' ? key : key.url);
const match = async (key: Request | string) => cached.get(urlOf(key))?.clone();
const cache = {
  match,
  keys: async (key?: Request | string, options?: CacheQueryOptions) => keysFor(cached.keys(), key, options),
  put: async (key: Request | string, response: Response) => void cached.set(urlOf(key), response),
  delete: async (key: Request | string) => cached.delete(urlOf(key)),
};
const cacheStorage = { keys: async () => [...(cached.size ? ['workbox-precache-v2'] : [])], open: async () => cache, match };

/** The network: each test says how it answers. */
let network: (request: Request, init?: RequestInit) => Promise<Response>;

const answer = (request: Request) => {
  const path = new URL(request.url).pathname;
  return new Response(path, { headers: { 'Content-Type': CONTENT_TYPE[path.split('.').pop()!] ?? 'text/plain' } });
};

class FakeExtendableEvent extends Event {
  promises: Promise<unknown>[] = [];
  waitUntil(promise: Promise<unknown>) {
    promise.catch(() => {});
    this.promises.push(promise);
  }
}

class FakeFetchEvent extends FakeExtendableEvent {
  request: Request;
  answered?: Promise<Response>;
  constructor(request: Request) {
    super('fetch');
    this.request = request;
  }
  respondWith(response: Promise<Response>) {
    this.answered ??= Promise.resolve(response);
  }
}

const scope = new EventTarget();
// A browser ignores what a listener returns; Node throws a rejected one as uncaught, and Workbox's install listener
// returns the promise it also gives to waitUntil.
const listen = scope.addEventListener.bind(scope);
scope.addEventListener = (type: string, listener: EventListenerOrEventListenerObject | null) =>
  listen(type, (event) => {
    (listener as EventListener)(event);
  });

beforeAll(async () => {
  // A worker resolves a relative address against its own; Node's Request refuses one.
  const NodeRequest = Request;
  vi.stubGlobal(
    'Request',
    class extends NodeRequest {
      constructor(input: Request | URL | string, init?: RequestInit) {
        super(typeof input === 'string' ? new URL(input, ORIGIN).href : input, init);
      }
    },
  );
  vi.stubGlobal('__WB_DISABLE_DEV_LOGS', true); // Workbox's own logger reads the true global
  vi.stubGlobal('self', scope);
  vi.stubGlobal('location', new URL(`${ORIGIN}/sw.js`));
  vi.stubGlobal('registration', { scope: `${ORIGIN}/` });
  vi.stubGlobal('caches', cacheStorage);
  vi.stubGlobal('ExtendableEvent', FakeExtendableEvent);
  vi.stubGlobal('FetchEvent', FakeFetchEvent);
  vi.stubGlobal('fetch', (request: Request, init?: RequestInit) => network(request, init));
  Object.assign(scope, {
    location: new URL(`${ORIGIN}/sw.js`),
    registration: { scope: `${ORIGIN}/` },
    caches: cacheStorage,
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    __WB_DISABLE_DEV_LOGS: true,
    __WB_MANIFEST: FILES.map((url) => ({ url, revision: url.endsWith('.html') ? '1' : null })),
  });
  await import('../../src/sw');
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  cached.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
});

/** The worker's answer to opening a screen of the app: the precached app page. */
function openPage() {
  const request = new Request(`${ORIGIN}/collection`);
  Object.defineProperty(request, 'mode', { value: 'navigate' });
  const event = new FakeFetchEvent(request);
  scope.dispatchEvent(event);
  return event.answered!;
}

function install() {
  const event = new FakeExtendableEvent('install');
  scope.dispatchEvent(event);
  return Promise.all(event.promises);
}

/** How a promise stands, read without waiting for it. */
function watch(promise: Promise<unknown>) {
  const seen = { outcome: 'waiting' };
  void promise.then(
    () => (seen.outcome = 'answered'),
    () => (seen.outcome = 'failed'),
  );
  return seen;
}

describe('a precached page that is missing from the cache', () => {
  it('is given up after 30 s when the network never answers', async () => {
    network = (request, init) => silence({ signal: init?.signal ?? request.signal });

    const seen = watch(openPage());
    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.outcome).toBe('failed');
  });

  it('is the network answer when that begins in time, however slow its body is', async () => {
    network = async (request, init) => {
      await new Promise((resolve) => setTimeout(resolve, 29_000));
      return slowBody(120_000, { signal: init?.signal ?? request.signal }, PAGE);
    };

    const text = openPage().then((response) => response.text());
    text.catch(() => {});
    await vi.advanceTimersByTimeAsync(149_000);

    await expect(text).resolves.toBe(PAGE);
  });
});

describe('an install', () => {
  it('precaches every file when all of them answer', async () => {
    network = async (request) => answer(request);

    const installing = install();
    await vi.runAllTimersAsync();
    await installing;

    expect([...cached.keys()].map((url) => new URL(url).pathname).sort()).toEqual(FILES.map((file) => `/${file}`).sort());
  });

  it('fails after 30 s on a file that never answers, rather than waiting for ever', async () => {
    network = async (request, init) =>
      request.url.includes('y.js') ? silence({ signal: init?.signal ?? request.signal }) : answer(request);

    const seen = watch(install());
    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.outcome).toBe('waiting');
    await vi.advanceTimersByTimeAsync(10);
    expect(seen.outcome).toBe('failed');
  });
});
