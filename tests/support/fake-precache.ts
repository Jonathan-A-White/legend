// The precache guard's fakes, shared by tests/unit/precache-guard.test.ts and features/steps/precache-guard.steps.ts.
export const ORIGIN = 'https://legend.test';
export const CSS_URL = `${ORIGIN}/assets/x.css`;
export const JS_URL = `${ORIGIN}/assets/y.js`;
export const STYLE = 'body{color:#eee}';

const urlOf = (request: Request | string) => (typeof request === 'string' ? request : request.url);

/** `cache.keys()` as a browser's: all the keys with no request, else only that URL's (any query set aside with ignoreSearch). */
export function keysFor(urls: Iterable<string>, request?: Request | string, options?: CacheQueryOptions) {
  const keys = [...urls].map((url) => new Request(url));
  if (request === undefined) return keys;
  const comparable = (url: string) => {
    const parsed = new URL(url);
    parsed.hash = '';
    if (options?.ignoreSearch) parsed.search = '';
    return parsed.href;
  };
  const asked = comparable(urlOf(request));
  return keys.filter((key) => comparable(key.url) === asked);
}

/** A CacheStorage with one precache, keyed by URL. */
export function fakeCaches(entries: Record<string, Response>) {
  const store = new Map(Object.entries(entries));
  const cache = {
    keys: async (request?: Request | string, options?: CacheQueryOptions) => keysFor(store.keys(), request, options),
    match: async (request: Request | string) => store.get(urlOf(request))?.clone(),
    delete: async (request: Request | string) => store.delete(urlOf(request)),
    put: async (request: Request | string, response: Response) => void store.set(urlOf(request), response),
  };
  const storage = { keys: async () => [`workbox-precache-v2-${ORIGIN}/`], open: async () => cache };
  return { store, storage: storage as unknown as CacheStorage };
}

export const html = () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
export const js = () => new Response('export {}', { headers: { 'Content-Type': 'text/javascript' } });

/** A fetch whose answer never begins: like the real one, it settles only when its signal is aborted. */
export const silence = (init?: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
  );

/** A stylesheet (or `text`) whose headers are here at once and whose body takes `ms`; aborting the fetch breaks the body, as it does in a browser. */
export function slowBody(ms: number, init?: RequestInit, text = STYLE): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const timer = setTimeout(() => {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      }, ms);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        controller.error(new DOMException('aborted', 'AbortError'));
      });
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/css' } });
}
