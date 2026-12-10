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

test('a session moves its cards once, even when it is answered again', () => {
  const deck = FlashcardDeck.restore('kim', { a: { box: 2, last: '2026-12-01' }, b: { box: 1, last: '2026-12-01' } });
  const answers = [
    { wordId: 'a', correct: false },
    { wordId: 'a', correct: true },
    { wordId: 'b', correct: true },
  ];
  deck.answerSession('run-1', answers, '2026-12-07');
  const once = deck.cards;
  assert.deepEqual(once, {
    a: { box: 1, last: '2026-12-07', session: 'run-1' },
    b: { box: 2, last: '2026-12-07', session: 'run-1' },
  });
  deck.answerSession('run-1', answers, '2026-12-08');
  assert.deepEqual(deck.cards, once);
  deck.answerSession('run-2', [{ wordId: 'b', correct: true }], '2026-12-08');
  assert.deepEqual(deck.cards.b, { box: 3, last: '2026-12-08', session: 'run-2' });
});
