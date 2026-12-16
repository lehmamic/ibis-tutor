import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FIT_SCALES, fitToOnePage, pdfPageCount } from './fitToOnePage.ts';

const pdf = (pages: number) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj <</Type /Pages /Count ${pages}>>\n` +
      Array.from({ length: pages }, (_, i) => `${i + 2} 0 obj <</Type /Page /Parent 1 0 R>>\n`).join(''),
    'latin1',
  );

test('the page count reads the page objects, not the page tree', () => {
  assert.equal(pdfPageCount(pdf(1)), 1);
  assert.equal(pdfPageCount(pdf(3)), 3);
});

test('a sheet that fits is printed once at full size', async () => {
  const scales: number[] = [];
  await fitToOnePage(async (scale) => (scales.push(scale), pdf(1)));
  assert.deepEqual(scales, [1]);
});

test('a long sheet is scaled down step by step until it fits on one page', async () => {
  const scales: number[] = [];
  await fitToOnePage(async (scale) => (scales.push(scale), pdf(scale > 0.75 ? 2 : 1)));
  assert.deepEqual(scales, [1, 0.9, 0.8, 0.7]);
});

test('a sheet too long for the smallest scale keeps only its first page', async () => {
  const calls: [number, boolean][] = [];
  await fitToOnePage(async (scale, onlyFirstPage = false) => (calls.push([scale, onlyFirstPage]), pdf(2)));
  assert.deepEqual(calls.at(-1), [FIT_SCALES.at(-1), true]);
  assert.equal(calls.length, FIT_SCALES.length + 1);
});
