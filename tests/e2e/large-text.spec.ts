// tests/e2e/large-text.spec.ts: a narrow phone (360x740) at text size Normal and Larger (mw-6qawrvj): on Home, the Collection, an
// item, Learn, the special years and Settings, no scroll box is wider than itself, every button, link and field ends inside the
// phone, and the bottom bar, the Sort row, the key-date rows and the Text size choices are whole and large enough to tap.
// A strip that is meant to scroll sideways (the Show chips, the coin folders, Looking at) keeps its own scroll.
// The same phone holds Add many's Review, the Wish list and the price sheet, the Country sheet and the Collection's search box (mw-79lkkz6).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fakeCamera } from './camera';
import { shot } from './shot';
import { layout, choosePhoto } from './table-photo';
import { openUnlocked } from './unlocked';

test.use({ viewport: { width: 360, height: 740 }, colorScheme: 'dark' });

const WIDTH = 360;

const base = { kind: 'coin', country: 'US', currency: 'USD', faceValue: null, mintMark: null, series: null, design: null, material: '', inscription: '', funFact: '', gradeGuess: null, gradeNotes: '', notes: '', tags: [], confidence: 'high', status: 'confirmed', deletedAt: null };

/** Words as long as a real coin's: the Facts list has to hold them beside its labels. The 1955 cent lights 'You have one!' on the special years. */
const ROWS = [
  { ...base, id: 'k1', denomination: 'Commemorative half dollar', year: 1936, mintMark: 'S', series: 'Commemorative half dollar', design: 'San Francisco-Oakland Bay Bridge', material: 'Ninety percent silver', gradeGuess: 'XF', gradeNotes: 'Light wear on the high points' },
  { ...base, id: 'k2', denomination: 'One cent', year: 1955, series: 'Lincoln cent' },
];

async function seed(page: Page, seeded: readonly object[] = ROWS): Promise<void> {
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
  }, seeded);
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

async function setSize(page: Page, size: string): Promise<void> {
  await page.getByRole('radio', { name: size, exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text-size', size.toLowerCase());
}

/** Every box anywhere on the page that scrolls sideways without being meant to, and the page itself. */
async function sidewaysBoxes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('html, body, body *')).flatMap((el) => {
      if (el.closest('.sr-only, .truncate') || el.matches('.overflow-x-auto')) return [];
      const box = el === document.documentElement || ['auto', 'scroll'].includes(getComputedStyle(el).overflowX);
      return box && el.scrollWidth > el.clientWidth ? [`"${el.getAttribute('aria-label') || el.tagName}" is ${el.scrollWidth} in ${el.clientWidth}`] : [];
    }),
  );
}

/** The lines of the words inside each of these that end past the edge of the box holding them, or past the phone. */
async function linesPast(page: Page, words: string, holder: string): Promise<string[]> {
  return page.locator(words).evaluateAll(
    (els, [holder, width]) =>
      els.flatMap((el) => {
        const edge = Math.min(el.closest(holder)!.getBoundingClientRect().right, width);
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects())
          .filter((line) => line.right > edge + 0.5)
          .map((line) => `"${el.textContent}" ends at ${Math.round(line.right)}, its box at ${Math.round(edge)}`);
      }),
    [holder, WIDTH] as const,
  );
}

/** A field's placeholder, when it is wider than the room for it, ends in an ellipsis. A search field keeps about 1em for its clear button, even while empty. */
async function placeholderCut(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((fields) =>
    (fields as HTMLInputElement[]).flatMap((field) => {
      const style = getComputedStyle(field);
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const clear = field.type === 'search' ? parseFloat(style.fontSize) : 0;
      const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - clear;
      const words = pen.measureText(field.placeholder).width;
      const ellipsis = style.textOverflow === 'ellipsis' && getComputedStyle(field, '::placeholder').textOverflow === 'ellipsis';
      return words > room && !ellipsis ? [`"${field.placeholder}" is ${Math.round(words)} in ${Math.round(room)}`] : [];
    }),
  );
}

const WISHED = { ...ROWS[0], id: 'w1', status: 'wished', askingPrice: 12, store: 'The coin shop on the corner of Main Street', wishedAt: Date.UTC(2026, 11, 1) };

/** Add many's Review of two coins: the second coin's back is a tenth smaller than its front, so an amber pair beside a sure one. */
async function review(page: Page): Promise<void> {
  await page.goto('/#/add/many');
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeEnabled();
  await choosePhoto(page, layout(2, 380));
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Backs' }).click();
  await expect(page.getByTestId('ghost-ring')).toHaveCount(2);
  await choosePhoto(page, layout(2, 380, 12).map((d, i) => (i === 1 ? { ...d, r: 342 } : d)));
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('button', { name: 'Check 1 first' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Back of coin/ })).toHaveCount(2);
}

for (const size of ['Normal', 'Larger']) {
  const at = size.toLowerCase();

  test(`Add many's Review fits a 360 px phone at text size ${size}`, async ({ page }) => {
    await fakeCamera(page);
    await openUnlocked(page);
    await page.goto('/#/settings');
    await setSize(page, size);
    await review(page);

    expect.soft(await sidewaysBoxes(page), 'scroll boxes').toEqual([]);
    for (const words of ['Same size', 'Looks sure', 'Back smaller']) {
      const box = (await page.getByText(words, { exact: true }).boundingBox())!;
      expect.soft(box.x + box.width, `"${words}" ends inside the phone`).toBeLessThanOrEqual(WIDTH);
    }
    expect.soft(await linesPast(page, '[data-testid="pair"] p', '[data-testid="pair"]'), 'words in their card').toEqual([]);
    await whole(page, '[data-testid="pair"] button, [data-testid="review-list"] ~ div button', 'the Review buttons');
    await page.getByTestId('review-list').evaluate((el) => (el.scrollTop = 0));
    await shot(page, `large-text-review-${at}`);
    await page.getByTestId('pair').last().scrollIntoViewIfNeeded();
    await shot(page, `large-text-review-sure-${at}`);

    // the rest of the screen: the swap line, the footer with Undo, and the Leave question
    await page.getByRole('button', { name: 'Swap' }).first().click();
    await expect(page.getByTestId('review-swapping')).toBeVisible();
    expect.soft(await sidewaysBoxes(page), 'scroll boxes while swapping').toEqual([]);
    await page.getByRole('button', { name: 'Cancel swap' }).click();
    await page.getByRole('button', { name: 'Looks right' }).click();
    await whole(page, '[data-testid="review-list"] ~ div button', 'the Review footer with Undo');
    await page.getByRole('button', { name: 'Close' }).click();
    await whole(page, '[role="alertdialog"] button', 'the Leave question');
  });

  test(`a long coin name stays inside its card on the Wish list at text size ${size}`, async ({ page }) => {
    await seed(page, [WISHED]);
    await setSize(page, size);
    await page.goto('/#/wishlist');
    await page.getByRole('button', { name: 'Save up for this' }).click();
    await page.getByRole('region', { name: 'Saving goal' }).waitFor();

    const name = 'Commemorative half dollar, 1936';
    await expect(page.getByText(name, { exact: true })).toHaveCount(2);
    expect.soft(await linesPast(page, 'section[aria-label="Saving goal"] p', 'section'), 'the goal card').toEqual([]);
    expect.soft(await linesPast(page, 'ul[aria-label="Wished coins"] p:not(.truncate)', 'article'), 'the row').toEqual([]);
    expect.soft(await sidewaysBoxes(page), 'scroll boxes').toEqual([]);
    await shot(page, `large-text-wishlist-${at}`);
    await page.getByRole('article', { name }).scrollIntoViewIfNeeded();
    await shot(page, `large-text-wishlist-row-${at}`);
  });

  test(`a long coin name stays inside the Confirm and price sheets at text size ${size}`, async ({ page }) => {
    await seed(page, [{ ...WISHED, status: 'considering', askingPrice: null, wishedAt: null }]);
    await setSize(page, size);
    await page.goto('/#/item/w1');
    await page.getByRole('button', { name: 'Check it', exact: true }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm' });
    await confirm.getByRole('button', { name: 'Wish for it' }).waitFor();
    expect.soft(await linesPast(page, '[role="dialog"] dd', 'dl'), 'the Confirm facts').toEqual([]);
    expect.soft(await sidewaysBoxes(page), 'the Confirm sheet scroll boxes').toEqual([]);
    await confirm.getByRole('button', { name: 'Wish for it' }).click();
    await page.getByRole('heading', { name: 'What is the asking price?' }).waitFor();

    expect.soft(await linesPast(page, '[role="dialog"] form > div:first-child p', 'form'), 'the name').toEqual([]);
    expect.soft(await sidewaysBoxes(page), 'the price sheet scroll boxes').toEqual([]);
    await shot(page, `large-text-wish-sheet-${at}`);
  });

  test(`a coin's caption stays in its tile on the Country sheet at text size ${size}`, async ({ page }) => {
    await seed(page);
    await setSize(page, size);
    await page.goto('/#/country/us');
    await page.getByRole('heading', { name: 'You have 2 from here' }).waitFor();

    const faults = await page.locator('main li > a').evaluateAll((tiles) =>
      tiles.flatMap((tile) => {
        const caption = tile.querySelector<HTMLElement>(':scope > span:last-child')!;
        const [t, c] = [tile.getBoundingClientRect(), caption.getBoundingClientRect()];
        const out: string[] = [];
        if (caption.scrollWidth > caption.clientWidth) out.push(`"${caption.textContent}" is ${caption.scrollWidth} in ${caption.clientWidth}`);
        if (c.left < t.left - 0.5 || c.right > t.right + 0.5) out.push(`"${caption.textContent}" spans ${Math.round(c.left)} to ${Math.round(c.right)}, its tile ${Math.round(t.left)} to ${Math.round(t.right)}`);
        return out;
      }),
    );
    await expect(page.locator('main li > a')).toHaveCount(2);
    expect.soft(faults, 'captions').toEqual([]);
    expect.soft(await sidewaysBoxes(page), 'scroll boxes').toEqual([]);
    await shot(page, `large-text-country-${at}`);
  });

  test(`the Collection's search placeholder fits or ends in an ellipsis at text size ${size}`, async ({ page }) => {
    await seed(page);
    await setSize(page, size);
    await page.goto('/#/collection');
    await page.getByRole('list', { name: 'Your collection' }).waitFor();
    expect(await placeholderCut(page, 'input[type="search"]')).toEqual([]);
    await shot(page, `large-text-search-${at}`);
  });

  test(`Edit's placeholders fit or end in an ellipsis at text size ${size}`, async ({ page }) => {
    await seed(page);
    await setSize(page, size);
    await page.goto('/#/item/k2');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await expect(page.locator('#edit-denomination')).toBeVisible();
    expect(await placeholderCut(page, '[role="dialog"] input[placeholder]')).toEqual([]);
  });
}

// Where there is room, nothing has moved: the words stay beside the pictures and the Country sheet keeps three tiles across (mw-79lkkz6).
test('at 390 px and text size Normal the words stay beside their pictures and the Country sheet has three tiles across', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeCamera(page);
  await seed(page, [...ROWS, { ...ROWS[1], id: 'k3' }, WISHED]);

  /** The words start to the right of the picture, not under it. */
  const beside = async (picture: Locator, words: Locator) => {
    const [p, w] = [(await picture.boundingBox())!, (await words.boundingBox())!];
    expect.soft(w.x, await words.innerText()).toBeGreaterThanOrEqual(p.x + p.width);
  };

  await page.goto('/#/country/us');
  await page.getByRole('heading', { name: 'You have 3 from here' }).waitFor();
  const tops = await page.locator('main li > a').evaluateAll((tiles) => tiles.map((t) => Math.round(t.getBoundingClientRect().top)));
  expect(tops).toEqual([tops[0], tops[0], tops[0]]);

  await page.goto('/#/wishlist');
  await page.getByRole('button', { name: 'Save up for this' }).click();
  const goal = page.getByRole('region', { name: 'Saving goal' });
  await beside(goal.locator('h2 + div > div').first(), goal.locator('h2 + div p').first());
  const row = page.getByRole('article');
  await beside(row.locator('a > div').first(), row.locator('a > div p').first());

  await review(page);
  for (const [i, words] of ['Back smaller', 'Same size'].entries()) await beside(page.getByRole('img', { name: /^Back of coin/ }).nth(i), page.getByText(words, { exact: true }));
});
