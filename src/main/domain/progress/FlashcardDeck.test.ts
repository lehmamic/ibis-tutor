import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FlashcardDeck } from './FlashcardDeck.ts';

test('an answered word moves its card like cardAfter, the other cards stay', () => {
  const deck = FlashcardDeck.restore('kim', { b: { box: 2, last: '2026-12-01' } });
  deck.answer('a', true, '2026-12-07');
  deck.answer('b', false, '2026-12-07');
  assert.deepEqual(deck.toFiles().cards, {
    a: { box: 1, last: '2026-12-07' },
    b: { box: 0, last: '2026-12-07' },
  });
  assert.deepEqual(deck.takeEvents(), []);
});

test('a broken cards file gives an empty deck', () => {
  assert.deepEqual(FlashcardDeck.restore('kim', null).cards, {});
});
