import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, daysBetween } from '../../../shared/contracts/dates.ts';
import { FlashcardBox } from './FlashcardBox.ts';
import type { ItemState, ItemStates, LearningItem } from './types.ts';

const TODAY = '2026-12-14';
const YESTERDAY = '2026-12-13';
const box = new FlashcardBox(daysBetween);

const item = (id: string, level = 1): LearningItem => ({ id, kind: 'task', level });
const state = (compartment: number, over: Partial<ItemState> = {}): ItemState => ({
  box: compartment,
  streak: 0,
  last: YESTERDAY,
  ...over,
});
const right = (s: ItemState | undefined, today = TODAY) => box.afterAnswer(s, { correct: true, today });
const wrong = (s: ItemState | undefined, today = TODAY) => box.afterAnswer(s, { correct: false, today });
const ids = (items: LearningItem[], states: ItemStates, count = 10) =>
  box.next(items, states, { today: TODAY, count }).map((p) => p.id);

test('three right answers in one practice move a new card to the second compartment', () => {
  const once = right(undefined);
  assert.deepEqual(once, { box: 1, streak: 1, last: TODAY, counted: TODAY });
  const twice = right(once);
  assert.equal(twice.streak, 2);
  assert.deepEqual(right(twice), { box: 2, streak: 0, last: TODAY, counted: TODAY });
});

test('the day a card moves up is used up: a fourth right answer does not count', () => {
  const moved = right(right(right(undefined)));
  assert.deepEqual(right(moved), moved);
  assert.equal(right(moved, addDays(TODAY, 1)).streak, 1);
});

test('from the second compartment on three right answers on three days move a card on', () => {
  for (const compartment of [2, 3, 4]) {
    let card = state(compartment);
    for (const day of [0, 1, 2]) {
      card = right(card, addDays(TODAY, day));
      card = right(card, addDays(TODAY, day));
    }
    assert.deepEqual(card, { box: compartment + 1, streak: 0, last: addDays(TODAY, 2), counted: addDays(TODAY, 2) });
  }
});

test('a wrong answer puts a card back into the first compartment, from every compartment', () => {
  for (const compartment of [1, 2, 3, 4, 5])
    assert.deepEqual(wrong(state(compartment, { streak: 2, counted: YESTERDAY })), {
      box: 1,
      streak: 0,
      last: TODAY,
      missed: true,
    });
});

test('a right answer after a mistake clears the mark of the mistake', () => {
  assert.equal(right(wrong(undefined)).missed, undefined);
});

test('a card in the last compartment stays there', () => {
  let card = state(5);
  for (let day = 0; day < 5; day++) card = right(card, addDays(TODAY, day));
  assert.equal(card.box, 5);
  assert.equal(card.streak, 3);
});

test('a card rests 0, 1, 3, 7 or 14 days', () => {
  const rest = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };
  for (const [compartment, days] of Object.entries(rest)) {
    const reasonAfter = (n: number) =>
      box.next(
        [item('a')],
        { a: state(Number(compartment), { last: addDays(TODAY, -n) }) },
        { today: TODAY, count: 1 },
      )[0].reason;
    assert.equal(reasonAfter(days), 'due', compartment);
    if (days) assert.equal(reasonAfter(days - 1), 'filled up', compartment);
  }
});

test('a round takes the first compartment, then what is due, then fills up from the next compartments', () => {
  const items = ['early4', 'early2', 'due3', 'due2', 'seen', 'fresh', 'missed'].map((id) => item(id));
  const states = {
    early4: state(4),
    early2: state(2, { last: TODAY }),
    due3: state(3, { last: '2026-12-01' }),
    due2: state(2),
    seen: state(1),
    missed: state(1, { missed: true, last: TODAY }),
  };
  assert.deepEqual(box.next(items, states, { today: TODAY, count: 10 }), [
    { id: 'missed', reason: 'again after a mistake' },
    { id: 'fresh', reason: 'never practised' },
    { id: 'seen', reason: 'due' },
    { id: 'due2', reason: 'due' },
    { id: 'due3', reason: 'due' },
    { id: 'early2', reason: 'filled up' },
    { id: 'early4', reason: 'filled up' },
  ]);
});

test('a round is full even when nothing is in the first compartment and nothing is due', () => {
  const items = [item('a'), item('b'), item('c')];
  const states = { a: state(3), b: state(2, { last: TODAY }), c: state(5) };
  assert.deepEqual(ids(items, states, 2), ['b', 'a']);
});

test('within the same age easy tasks come first and equal ones keep their order', () => {
  assert.deepEqual(ids([item('hard', 4), item('b', 1), item('a', 1), item('middle', 2)], {}), [
    'b',
    'a',
    'middle',
    'hard',
  ]);
});

test('the summary counts what was practised, is due, is secure and sits in which box; never practised is in no box', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => item(id));
  const states = { a: state(5), b: state(2), c: state(2, { last: TODAY }) };
  assert.deepEqual(box.summary(items, states, TODAY), {
    total: 4,
    practised: 3,
    due: 1,
    secure: 1,
    dueSecure: 0,
    boxes: [0, 2, 0, 0, 1],
  });
});

test('the summary counts secure items whose rest is over as due and secure', () => {
  const items = ['a', 'b'].map((id) => item(id));
  const states = { a: state(5, { last: addDays(TODAY, -20) }), b: state(5) };
  assert.deepEqual(box.summary(items, states, TODAY), {
    total: 2,
    practised: 2,
    due: 1,
    secure: 2,
    dueSecure: 1,
    boxes: [0, 0, 0, 0, 2],
  });
});
