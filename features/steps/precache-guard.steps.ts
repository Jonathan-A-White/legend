// features/steps/precache-guard.steps.ts: runs features/precache-guard.feature: the two guarded
// network fetches of pwa-kit/worker-guard under fake timers, with the fakes of tests/support/fake-precache.ts.
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { loadFeature, describeFeature } from '@amiceli/vitest-cucumber';
import { healPrecache, serveAsset } from 'pwa-kit/worker-guard';
import { CSS_URL, fakeCaches, html, js, JS_URL, silence, slowBody, STYLE } from '../../tests/support/fake-precache';

const feature = await loadFeature('features/precache-guard.feature');

describeFeature(feature, ({ Scenario }) => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  Scenario('A stylesheet that never answers is given up', ({ Given, When, Then }) => {
    let outcome = 'waiting';
    Given('a stylesheet the precache does not hold and a network that never answers', () => {
      vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => silence(init)));
    });
    When('the page asks for it and 30 seconds pass', async () => {
      void serveAsset(new Request(CSS_URL), fakeCaches({}).storage).then(
        () => (outcome = 'answered'),
        () => (outcome = 'failed'),
      );
      await vi.advanceTimersByTimeAsync(30_000);
    });
    Then('the request fails as a failed fetch does', () => {
      expect(outcome).toBe('failed');
    });
  });

  Scenario('One file that never answers does not hold back the others on activate', ({ Given, When, Then }) => {
    const fake = fakeCaches({ [CSS_URL]: html(), [JS_URL]: html() });
    let healed = false;
    Given('a poisoned stylesheet and a poisoned script, and a network that never answers for the stylesheet', () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init?: RequestInit) => (url === CSS_URL ? silence(init) : js())),
      );
    });
    When('the new worker heals the precache and 30 seconds pass', async () => {
      void healPrecache(fake.storage).then(() => (healed = true));
      await vi.advanceTimersByTimeAsync(30_000);
    });
    Then('the script is kept again and the healing has ended', () => {
      expect(healed).toBe(true);
      expect(fake.store.get(CSS_URL)?.headers.get('Content-Type')).toBe('text/html'); // still there, unchanged
      expect(fake.store.get(JS_URL)?.headers.get('Content-Type')).toBe('text/javascript');
    });
  });

  Scenario('A slow body is served whole', ({ Given, When, Then }) => {
    let text: Promise<string>;
    Given('a network that begins its answer at once and sends the body over two minutes', () => {
      vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => slowBody(120_000, init)));
    });
    When('the page asks for the stylesheet and two minutes pass', async () => {
      const answer = await serveAsset(new Request(CSS_URL), fakeCaches({}).storage);
      text = answer.text();
      text.catch(() => {});
      await vi.advanceTimersByTimeAsync(120_000);
    });
    Then('the whole stylesheet arrives', async () => {
      await expect(text).resolves.toBe(STYLE);
    });
  });
});
