// tests/e2e/large-text.spec.ts: a narrow phone (360x740) at text size Normal and Larger (mw-6qawrvj): on Home, the Collection, an
// item, Learn, the special years and Settings, no scroll box is wider than itself, every button, link and field ends inside the
// phone, and the bottom bar, the Sort row, the key-date rows and the Text size choices are whole and large enough to tap.
// A strip that is meant to scroll sideways (the Show chips, the coin folders, Looking at) keeps its own scroll.
import { expect, test, type Page } from '@playwright/test';
import { shot } from './shot';
import { openUnlocked } from './unlocked';

test.use({ viewport: { width: 360, height: 740 }, colorScheme: 'dark' });

const WIDTH = 360;

const base = { kind: 'coin', country: 'US', currency: 'USD', faceValue: null, mintMark: null, series: null, design: null, material: '', inscription: '', funFact: '', gradeGuess: null, gradeNotes: '', notes: '', tags: [], confidence: 'high', status: 'confirmed', deletedAt: null };

/** Words as long as a real coin's: the Facts list has to hold them beside its labels. The 1955 cent lights 'You have one!' on the special years. */
const ROWS = [
  { ...base, id: 'k1', denomination: 'Commemorative half dollar', year: 1936, mintMark: 'S', series: 'Commemorative half dollar', design: 'San Francisco-Oakland Bay Bridge', material: 'Ninety percent silver', gradeGuess: 'XF', gradeNotes: 'Light wear on the high points' },
  { ...base, id: 'k2', denomination: 'One cent', year: 1955, series: 'Lincoln cent' },
];

async function seed(page: Page): Promise<void> {
  await openUnlocked(page);
  await page.goto('/#/settings');
  await page.getByRole('radiogroup', { name: 'Text size' }).waitFor();
  await page.evaluate(async (rows) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('legend');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('items', 'readwrite');
      rows.forEach((row, i) => tx.objectStore('items').put({ ...row, createdAt: i + 1, updatedAt: i + 1 }));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, ROWS);
}

/** What is wider than the phone on this screen: scroll boxes that scroll sideways, and controls that end past the right edge. */
async function tooWide(page: Page): Promise<string[]> {
  return page.evaluate((width) => {
    const found: string[] = [];
    const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40) || el.tagName).replace(/\s+/g, ' ');
    const sideways = (el: Element) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX);
    // a box that scrolls up and down is a screen's scroll box; one that only scrolls sideways is a strip meant to
    const strip = (el: Element) => sideways(el) && el.matches('.overflow-x-auto');
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('main, main *, nav, nav ul'))) {
      if (strip(el) || el.closest('.sr-only, .truncate')) continue;
      const box = el.matches('main, nav, nav ul') || sideways(el);
      if (box && el.scrollWidth > el.clientWidth) found.push(`scroll box "${name(el)}" is ${el.scrollWidth} in ${el.clientWidth}`);
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a[href], input, select'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || el.closest('.sr-only')) continue;
      let inStrip = false;
      for (let p = el.parentElement; p; p = p.parentElement) if (strip(p)) inStrip = true;
      if (!inStrip && r.right > width + 0.5) found.push(`"${name(el)}" ends at ${Math.round(r.right)}`);
    }
    return found;
  }, WIDTH);
}

/** Every one of these is at least 44 px high, ends inside the phone, holds its words, and a tap at its middle reaches it. */
async function whole(page: Page, selector: string, what: string): Promise<void> {
  const faults = await page.locator(selector).evaluateAll(
    (els, width) =>
      els.flatMap((el) => {
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        const name = el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName;
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const out: string[] = [];
        if (r.height < 44) out.push(`"${name}" is ${r.height} px high`);
        if (r.left < 0 || r.right > width + 0.5) out.push(`"${name}" spans ${Math.round(r.left)} to ${Math.round(r.right)}`);
        if (el.scrollWidth > el.clientWidth && el.tagName !== 'SELECT') out.push(`"${name}" cuts its words (${el.scrollWidth} in ${el.clientWidth})`);
        if (!hit || !el.contains(hit)) out.push(`"${name}" cannot be tapped`);
        if (el instanceof HTMLSelectElement) {
          // a select cuts its chosen word silently: compare it with the width it would take by itself
          const free = el.cloneNode(true) as HTMLSelectElement;
          free.style.cssText = 'position:absolute;width:max-content;min-width:0;max-width:none;flex:none;visibility:hidden';
          el.parentElement!.append(free);
          if (free.offsetWidth > r.width + 0.5) out.push(`"${name}" cuts its words (${free.offsetWidth} in ${Math.round(r.width)})`);
          free.remove();
        }
        return out;
      }),
    WIDTH,
  );
  expect(await page.locator(selector).count(), `${what}: found`).toBeGreaterThan(0);
  expect.soft(faults, what).toEqual([]);
}

/** A key date's name and its badge both stay inside their card. */
async function keyDatesWhole(page: Page): Promise<void> {
  const faults = await page.locator('[data-key-date]').evaluateAll((cards) =>
    cards.flatMap((card) => {
      const edge = card.getBoundingClientRect().right;
      return Array.from(card.querySelectorAll('h3, h3 + span')).flatMap((el) => {
        const right = el.getBoundingClientRect().right;
        return right > edge || el.scrollWidth > el.clientWidth + 1 ? [`${card.getAttribute('data-key-date')}: "${el.textContent}" ends at ${Math.round(right)}, the card at ${Math.round(edge)}`] : [];
      });
    }),
  );
  expect(await page.locator('[data-key-date]').count(), 'key-date row: found').toBeGreaterThan(0);
  expect.soft(faults, 'the key-date row').toEqual([]);
}

interface Screen {
  name: string;
  hash: string;
  ready: (page: Page) => Promise<void>;
  rows?: (page: Page) => Promise<void>;
}

const heading = (name: string) => (page: Page) => page.getByRole('heading', { name, exact: true }).waitFor();

const SCREENS: Screen[] = [
  { name: 'home', hash: '#/', ready: (page) => page.locator('main').waitFor() },
  {
    name: 'collection',
    hash: '#/collection',
    ready: async (page) => {
      await page.getByRole('list', { name: 'Your collection' }).getByRole('listitem').nth(1).waitFor();
    },
    rows: (page) => whole(page, 'main select, main [aria-label="View"] button, main div:has(> [aria-label="View"]) > button', 'the Sort row'),
  },
  { name: 'item', hash: '#/item/k1', ready: (page) => page.getByRole('region', { name: 'Facts' }).waitFor() },
  { name: 'learn', hash: '#/learn', ready: heading('Learn') },
  {
    name: 'years',
    hash: '#/learn/years',
    ready: (page) => page.getByText('You have one!').first().waitFor(),
    rows: keyDatesWhole,
  },
  {
    name: 'settings',
    hash: '#/settings',
    ready: (page) => page.getByRole('radiogroup', { name: 'Text size' }).waitFor(),
    rows: (page) => whole(page, '[role="radiogroup"][aria-label="Text size"] button', 'the Text size choices'),
  },
];

for (const size of ['Normal', 'Larger']) {
  test(`no screen is wider than a 360 px phone at text size ${size}`, async ({ page }) => {
    await seed(page);
    await page.getByRole('radio', { name: size, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', size.toLowerCase());
    for (const screen of SCREENS) {
      await page.goto(`/${screen.hash}`);
      await screen.ready(page);
      expect.soft(await tooWide(page), `${screen.name} at ${size}: wider than the phone`).toEqual([]);
      await whole(page, 'nav[aria-label="Screens"] a', `the bottom bar on ${screen.name}`);
      await screen.rows?.(page);
      await shot(page, `large-text-${screen.name}-${size.toLowerCase()}`);
    }
  });
}

// The phone the screens are drawn for: the Sort row and the key dates that fitted on one line before still do.
test('at 390 px and text size Normal the Sort row and a short key date stay on one line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await page.goto('/#/collection');
  const sort = page.getByRole('combobox', { name: 'Sort' });
  const select = page.getByRole('button', { name: 'Select', exact: true });
  await select.waitFor();
  await whole(page, 'main select', 'the Sort select');
  expect((await select.boundingBox())!.y).toBe((await sort.boundingBox())!.y);
  await page.goto('/#/learn/years');
  const card = page.locator('[data-key-date="1914-D"]');
  const name = (await card.locator('h3').boundingBox())!;
  const badge = (await card.locator('h3 + span').boundingBox())!;
  expect(badge.y).toBeLessThan(name.y + name.height);
});
