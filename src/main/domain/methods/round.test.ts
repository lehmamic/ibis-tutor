import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleMethod } from '../../../../test/fakes/methods.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { daysBetween } from '../../../shared/contracts/dates.ts';
import { FlashcardBox } from './FlashcardBox.ts';
import { byTopic } from './itemGroups.ts';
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
  more: { known?: string[]; ratedKnown?: string[]; unfit?: string[] } = {},
) =>
  buildRound(byTopic(items, topics, toolbox), states, {
    today: TODAY,
    count,
    recent,
    focused: new Set(focused),
    known: new Set(more.known ?? []),
    ratedKnown: new Set(more.ratedKnown ?? []),
    unfit: new Set(more.unfit ?? []),
  });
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

const PRACTISED = { box: 1, streak: 0, last: '2026-12-01' };
const allPractised = (missed: ItemStates): ItemStates => ({
  b: PRACTISED,
  c: PRACTISED,
  d: PRACTISED,
  e: PRACTISED,
  ...missed,
});

test('an item that was just shown comes back after three others', () => {
  const missed = allPractised({ a: { box: 1, streak: 0, last: TODAY, missed: true } });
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
  const missed = allPractised({ a: { box: 1, streak: 0, last: TODAY, missed: true } });
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  assert.deepEqual(ids(items, 5, missed, ['a'], ['a']), ['b', 'c', 'd', 'a', 'e']);
});

test('with two methods, what one wants comes before what the other fills up with, the focus first', () => {
  const states: ItemStates = { a1: RESTING, a2: RESTING };
  const items = [item('a1'), item('a2'), item('b1', 'tp-b'), item('b2', 'tp-b')];
  assert.deepEqual(ids(items, 4, states), ['b2', 'b1', 'a1', 'a2']);
  assert.deepEqual(ids(items, 4, states, [], ['b1', 'a2']), ['b1', 'b2', 'a2', 'a1']);
});

const MISSED = { box: 1, streak: 0, last: TODAY, missed: true as const };

test('in the overview, items never practised come first and a missed one only after every third', () => {
  const items = ['m1', 'm2', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'].map((id) => item(id));
  const states: ItemStates = { m1: MISSED, m2: MISSED };
  const entries = round(items, 20, states);
  assert.deepEqual(
    entries.map((e) => e.id),
    ['n1', 'n2', 'n3', 'm1', 'n4', 'n5', 'n6', 'm2', 'n7'],
  );
  assert.ok(entries.every((e) => e.phase === 'overview' && e.topicId === 'tp-a'));
});

test('in the overview, due items come after every item never practised', () => {
  const states: ItemStates = { d1: { box: 1, streak: 1, last: '2026-12-01' } };
  assert.deepEqual(
    ids(
      ['d1', 'n1', 'n2'].map((id) => item(id)),
      5,
      states,
    ),
    ['n1', 'n2', 'd1'],
  );
});

test('what a round did not reach is still never practised and comes first next time', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => item(id));
  const first = ids(items, 2);
  const states: ItemStates = Object.fromEntries(first.map((id) => [id, { box: 1, streak: 1, last: TODAY }]));
  assert.deepEqual(first, ['a', 'b']);
  assert.deepEqual(ids(items, 2, states), ['c', 'd']);
});

test('once everything was practised the topic consolidates in the order of its method', () => {
  const states = allPractised({ a: MISSED });
  const entries = round(
    ['a', 'b', 'c', 'd', 'e'].map((id) => item(id)),
    5,
    states,
  );
  assert.deepEqual(
    entries.map((e) => [e.id, e.reason]),
    [
      ['a', 'again after a mistake'],
      ['b', 'due'],
      ['c', 'due'],
      ['d', 'due'],
      ['e', 'due'],
    ],
  );
  assert.ok(entries.every((e) => e.phase === 'consolidate'));
});

const SECURE_DUE = { box: 5, streak: 0, last: '2026-11-01', counted: '2026-11-01' };
const SECURE_RESTING = { box: 5, streak: 0, last: TODAY, counted: TODAY };

test('a secure topic is maintained: only what is due, the rest fills up at the end of the whole round', () => {
  const states: ItemStates = { a1: SECURE_RESTING, a2: SECURE_DUE };
  const items = [item('a1'), item('a2'), item('b1', 'tp-b')];
  const entries = round(items, 5, states);
  assert.deepEqual(
    entries.map((e) => [e.id, e.phase, e.reason]),
    [
      ['a2', 'maintain', 'due'],
      ['b1', 'overview', 'never practised'],
      ['a1', 'maintain', 'filled up'],
    ],
  );
});

test('prior knowledge comes after the others of the same reason, but still comes', () => {
  const items = ['k', 'a', 'b'].map((id) => item(id));
  assert.deepEqual(ids(items, 3, {}, [], [], { known: ['k'] }), ['a', 'b', 'k']);
  assert.deepEqual(ids([item('k')], 3, {}, [], [], { known: ['k'] }), ['k']);
});

test('a topic rated «kann ich» without answers waits behind the others, the rating stops counting with answers', () => {
  const items = [item('a1'), item('a2'), item('b1', 'tp-b'), item('b2', 'tp-b')];
  assert.deepEqual(ids(items, 4, {}, [], [], { ratedKnown: ['tp-a'] }), ['b2', 'b1', 'a1', 'a2']);
  const answered: ItemStates = { a2: { box: 1, streak: 1, last: '2026-12-01' } };
  assert.deepEqual(ids(items, 4, answered, [], [], { ratedKnown: ['tp-a'] }), ['a1', 'b2', 'a2', 'b1']);
});

test('items of a stumbling block come first only while the topic is in the consolidate phase', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  const blockedRound = (states: ItemStates) =>
    buildRound(byTopic(items, topics, toolbox), states, { today: TODAY, count: 5, blocked: new Set(['d']) }).map(
      (e) => e.id,
    );
  const consolidating = { ...allPractised({}), a: PRACTISED };
  assert.equal(blockedRound(consolidating)[0], 'd');
  const overview = allPractised({});
  assert.notEqual(blockedRound(overview)[0], 'd', 'the overview shows the whole topic first');
  const secure = { box: 5, streak: 3, last: TODAY };
  const maintain = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((id) => [id, secure]));
  assert.deepEqual(
    blockedRound(maintain),
    round(items, 5, maintain).map((e) => e.id),
    'a held topic stays as it is',
  );
});

test('a final pass takes the least recently practised items first, in turns over the topics', () => {
  const items = [item('a1'), item('a2'), item('a3'), item('b1', 'tp-b'), item('b2', 'tp-b')];
  const states: ItemStates = {
    a1: { box: 5, streak: 0, last: '2026-12-10' },
    a2: { box: 2, streak: 0, last: '2026-11-20' },
    b1: { box: 1, streak: 1, last: '2026-12-01' },
    b2: { box: 1, streak: 0, last: '2026-12-12' },
  };
  const pass = (count: number, s: ItemStates) =>
    buildRound(byTopic(items, topics, toolbox), s, { today: TODAY, count, finalPass: true }).map((e) => e.id);
  assert.deepEqual(pass(5, states), ['a3', 'b1', 'a2', 'b2', 'a1'], 'secure and rated items come too');
  const first = pass(3, states);
  const later = Object.fromEntries(first.map((id) => [id, { box: 1, streak: 0, last: TODAY }]));
  const second = pass(2, { ...states, ...later });
  assert.deepEqual([...first, ...second].sort(), ['a1', 'a2', 'a3', 'b1', 'b2'], 'two parts cover the whole scope');
});

test('items the kid finds too hard or too easy come after the others of the same reason and are never lost', () => {
  const items = [item('a'), item('b'), item('c')];
  assert.deepEqual(ids(items, 3, {}, [], [], { unfit: ['a'] }), ['b', 'c', 'a']);
  assert.deepEqual(ids(items, 3, {}, [], [], { unfit: ['a', 'b', 'c'] }), ids(items, 3));
});

test('a word is never practised by ear before it was practised in writing', () => {
  const heard = { ...item('w~hear-write'), kind: 'word' as const, heardWordId: 'w' };
  assert.deepEqual(ids([item('w'), heard], 5), ['w']);
  assert.ok(ids([item('w'), heard], 5, { w: PRACTISED }).includes('w~hear-write'));
});
