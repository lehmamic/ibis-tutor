import assert from 'node:assert/strict';
import { test } from 'node:test';

import { daysBetween } from '../../../shared/contracts/dates.ts';
import { cardAfter, cardAfter as updateCard, dueWords, isDue, isKnown } from './flashcards.ts';

test('flashcards: right moves up a box, wrong goes back to box 1', () => {
  let cards = updateCard({}, 'a', true, '2026-11-30');
  assert.equal(cards.a.box, 1);
  cards = updateCard(cards, 'a', false, '2026-12-01');
  assert.equal(cards.a.box, 0);
  const words = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(
    dueWords(words, cards, '2026-12-01', 2, daysBetween).map((w) => w.id),
    ['a', 'b'],
  );
});

test('a flashcard goes one box up when right (at most 5) and back to 0 when wrong', () => {
  let cards = cardAfter({}, 'w', true, '2026-12-07');
  assert.deepEqual(cards.w, { box: 1, last: '2026-12-07' });
  for (let i = 0; i < 9; i++) cards = cardAfter(cards, 'w', true, '2026-12-08');
  assert.equal(cards.w.box, 5);
  cards = cardAfter(cards, 'w', false, '2026-12-09');
  assert.deepEqual(cards.w, { box: 0, last: '2026-12-09' });
  assert.deepEqual(cardAfter({ other: { box: 3, last: null } }, 'w', true, '2026-12-07').other, { box: 3, last: null });
});

test('a flashcard rests as many days as its box says', () => {
  assert.ok(isDue(undefined, '2026-12-07', daysBetween));
  assert.ok(isDue({ box: 2, last: null }, '2026-12-07', daysBetween));
  assert.ok(!isDue({ box: 2, last: '2026-12-06' }, '2026-12-07', daysBetween));
  assert.ok(isDue({ box: 2, last: '2026-12-05' }, '2026-12-07', daysBetween));
});

test('a word counts as known from box 2', () => {
  assert.deepEqual([undefined, { box: 1, last: null }, { box: 2, last: '2026-12-01' }].map(isKnown), [
    false,
    false,
    true,
  ]);
});
