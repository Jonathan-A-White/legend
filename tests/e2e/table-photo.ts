// tests/e2e/table-photo.ts: the photo of a table with coins on it (4000x3000, four across), drawn in the page, and handed to Add many's
// gallery input, for the specs that go through Fronts, Backs and Review.
import type { Page } from '@playwright/test';

const WIDTH = 4000;
const HEIGHT = 3000;
const COLUMNS = 4;

interface Disc {
  x: number;
  y: number;
  r: number;
}

/** The first `n` coins of a 4x3 layout, each a thousand pixels from the next; `shift` moves every one a little, as a turned coin lies. */
export const layout = (n: number, r: number, shift = 0): Disc[] =>
  Array.from({ length: n }, (_, i) => ({ x: 500 + (i % COLUMNS) * 1000 + shift, y: 500 + Math.floor(i / COLUMNS) * 1000 - shift, r }));

/** A JPEG of a plain table with the discs on it, as base64. Drawn in the page, so no image library is needed. */
async function tablePhoto(page: Page, discs: Disc[]): Promise<string> {
  return page.evaluate(
    async ([width, height, coins]) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#e4e1d8';
      g.fillRect(0, 0, width, height);
      for (const c of coins) {
        const shine = g.createRadialGradient(c.x - c.r * 0.3, c.y - c.r * 0.3, c.r * 0.1, c.x, c.y, c.r);
        shine.addColorStop(0, '#f2e6c8');
        shine.addColorStop(1, '#a9803a');
        g.fillStyle = shine;
        g.beginPath();
        g.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#6b4c1c';
        g.lineWidth = c.r * 0.06;
        g.beginPath();
        g.arc(c.x, c.y, c.r * 0.86, 0, Math.PI * 2);
        g.stroke();
      }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no photo'))), 'image/jpeg', 0.85));
      canvas.width = 0;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    },
    [WIDTH, HEIGHT, discs] as const,
  );
}

/** Chooses a photo drawn from `discs` with Use a photo. */
export async function choosePhoto(page: Page, discs: Disc[]): Promise<void> {
  const buffer = Buffer.from(await tablePhoto(page, discs), 'base64');
  await page.getByTestId('gallery-input').setInputFiles({ name: 'coins.jpg', mimeType: 'image/jpeg', buffer });
}
