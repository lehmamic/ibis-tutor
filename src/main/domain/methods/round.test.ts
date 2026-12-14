import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleMethod } from '../../../../test/fakes/methods.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { daysBetween } from '../../../shared/contracts/dates.ts';
import { FlashcardBox } from './FlashcardBox.ts';
import { byMethod } from './itemGroups.ts';
import { MethodToolbox } from './MethodToolbox.ts';
import { buildRound } from './round.ts';
import type { ItemStates, LearningItem } from './types.ts';

const TODAY = '2026-12-14';
const toolbox = new MethodToolbox([new FlashcardBox(daysBetween), sampleMethod]);
const topics = [topic('tp-a'), topic('tp-b', 'fr', { method: sampleMethod.id })];
const item = (id: string, topicId = 'tp-a'): LearningItem => ({ id, kind: 'task', level: 1, topicId });
const round = (
  items: LearningItem[],
  count: number,
  states: ItemStates = {},
  recent: string[] = [],
  focused: string[] = [],
) => buildRound(byMethod(items, topics, toolbox), states, { today: TODAY, count, recent, focused: new Set(focused) });
const ids = (...args: Parameters<typeof round>) => round(...args).map((e) => e.id);

test('a scope with two methods takes turns and every entry names its method', () => {
  const items = [item('a1'), item('a2'), item('a3'), item('b1', 'tp-b'), item('b2', 'tp-b')];
  const entries = round(items, 4);
  assert.deepEqual(
    entries.map((e) => e.method.name),
    ['Karteikasten', sampleMethod.name, 'Karteikasten', sampleMethod.name],
  );
  assert.equal(new Set(entries.map((e) => e.id)).size, 4);
});

test('an item that was just shown comes back after three others', () => {
  const missed: ItemStates = { a: { box: 1, streak: 0, last: TODAY, missed: true } };
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  assert.deepEqual(ids(items, 5, missed, ['a']), ['b', 'c', 'd', 'a', 'e']);
  assert.deepEqual(ids(items, 5, missed, ['a', 'x']), ['b', 'c', 'a', 'd', 'e']);
  assert.deepEqual(ids(items, 5, missed, ['a', 'x', 'y', 'z']), ['a', 'b', 'c', 'd', 'e']);
});

test('the gap never pulls an item forward and never shortens the round', () => {
  const seen: ItemStates = { a: { box: 2, streak: 0, last: TODAY, counted: TODAY } };
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  assert.deepEqual(ids(items, 5, seen, ['a']), ['b', 'c', 'd', 'e', 'a']);
  assert.deepEqual(ids([item('a')], 5, seen, ['a']), ['a']);
  assert.deepEqual(ids(items.slice(0, 3), 2, seen, ['a']), ['b', 'c']);
});

test('fewer items than asked give a shorter round without doubles, and the same input gives the same round', () => {
  const items = [item('a'), item('b')];
  assert.deepEqual(ids(items, 8), ['a', 'b']);
  assert.deepEqual(round(items, 8), round(items, 8));
  assert.deepEqual(round([], 8), []);
});

const RESTING = { box: 2, streak: 0, last: TODAY, counted: TODAY };

test('the focus goes first among what is wanted, also from far back, and the rest fills the round', () => {
  const items = Array.from({ length: 12 }, (_, i) => item(`i${i + 1}`));
  assert.deepEqual(ids(items, 4, {}, [], ['i11', 'i12']), ['i11', 'i12', 'i1', 'i2']);
});

test('filled-up items stay last even in the focus, and go first among themselves', () => {
  const states: ItemStates = { a: RESTING, b: RESTING };
  const items = ['a', 'b', 'c', 'd'].map((id) => item(id));
  assert.deepEqual(ids(items, 4, states, [], ['b']), ['c', 'd', 'b', 'a']);
});

test('the gap after a missed item holds with a focus', () => {
  const missed: ItemStates = { a: { box: 1, streak: 0, last: TODAY, missed: true } };
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  assert.deepEqual(ids(items, 5, missed, ['a'], ['a']), ['b', 'c', 'd', 'a', 'e']);
});

test('with two methods, what one wants comes before what the other fills up with, the focus first', () => {
  const states: ItemStates = { a1: RESTING, a2: RESTING };
  const items = [item('a1'), item('a2'), item('b1', 'tp-b'), item('b2', 'tp-b')];
  assert.deepEqual(ids(items, 4, states), ['b2', 'b1', 'a1', 'a2']);
  assert.deepEqual(ids(items, 4, states, [], ['b1', 'a2']), ['b1', 'b2', 'a2', 'a1']);
});
