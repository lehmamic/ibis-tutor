import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resultBlocks } from './resultBlocks.ts';
import type { SheetMistake } from './types.ts';

const mistake = (label: SheetMistake['label']): SheetMistake => ({ label, step: 's', question: 'q', given: '1' });

test('the labels of the mistakes lead, each block once', () => {
  assert.deepEqual(
    resultBlocks({
      mistakes: [mistake('regrouping'), mistake('units'), mistake('regrouping'), mistake('other')],
      stumblingBlocks: ['Minus', 'Übertrag'],
    }),
    ['Übertrag', 'Einheiten', 'Minus'],
  );
});

test('at most ten blocks, and a result without mistakes or blocks reads as empty', () => {
  const stumblingBlocks = Array.from({ length: 12 }, (_, i) => 'b' + i);
  const blocks = resultBlocks({ mistakes: [mistake('units')], stumblingBlocks });
  assert.equal(blocks.length, 10);
  assert.equal(blocks[0], 'Einheiten');
  assert.deepEqual(resultBlocks({ stumblingBlocks: ['Minus'] }), ['Minus']);
  assert.deepEqual(resultBlocks({}), []);
  assert.deepEqual(resultBlocks(undefined), []);
});

test('broken lists from a damaged file read as empty, broken entries are skipped', () => {
  const blocks = (result: unknown) => resultBlocks(result as Parameters<typeof resultBlocks>[0]);
  assert.deepEqual(blocks(null), []);
  assert.deepEqual(blocks({ mistakes: null, stumblingBlocks: ['Minus'] }), ['Minus']);
  assert.deepEqual(blocks({ mistakes: [mistake('units')], stumblingBlocks: null }), ['Einheiten']);
  assert.deepEqual(blocks({ mistakes: 'x', stumblingBlocks: {} }), []);
  assert.deepEqual(blocks({ mistakes: [null, 'x', mistake('units')], stumblingBlocks: [null, 3, 'Minus'] }), [
    'Einheiten',
    'Minus',
  ]);
});
