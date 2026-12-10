// topics.test.ts – What practising for a plan step or a goal covers (shared/topics.ts, practiceScope and scopeItems),
// and the topic of a worksheet (sheetTopic).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  goalLevels,
  inScope,
  liveLevels,
  liveScope,
  practiceScope,
  scopeEnough,
  scopeItems,
  scopeWays,
  sheetTaskTopics,
  sheetTopic,
} from './topics.ts';

const topics = [
  { id: 'tp-a', subject: 'fr' },
  { id: 'tp-old', subject: 'fr', mergedInto: 'tp-a' },
  { id: 'tp-b', subject: 'fr' },
  { id: 'tp-m', subject: 'ma' },
];

const items = [
  { id: '1', subject: 'fr', topicId: 'tp-a' },
  { id: '2', subject: 'fr', topicId: 'tp-old' },
  { id: '3', subject: 'fr' },
  { id: '4', subject: 'ma', topicId: 'tp-m' },
  { id: '5', subject: 'fr', topicId: 'tp-b' },
];

test("the scope: a step's own topic, else its goal's topics, else the whole subject", () => {
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-a' }, { topicIds: ['tp-a', 'tp-b'] }), ['tp-a']);
  assert.deepEqual(practiceScope(topics, {}, { topicIds: ['tp-a', 'tp-b'] }), ['tp-a', 'tp-b']);
  assert.deepEqual(practiceScope(topics, undefined, { topicIds: ['tp-b'] }), ['tp-b']); // a free sheet of a goal
  assert.deepEqual(practiceScope(topics, {}, {}), []);
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-old' }, { topicIds: ['tp-a', 'tp-b'] }), ['tp-a']); // merged: leads on
});

test('a goal practises only topics of its own subject', () => {
  assert.deepEqual(practiceScope(topics, undefined, { subject: 'fr', topicIds: ['tp-a', 'tp-m'] }), ['tp-a']);
});

test("a step whose topic is gone practises its goal's topics, never the whole subject by itself", () => {
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-gone' }, { topicIds: ['tp-a', 'tp-b'] }), ['tp-a', 'tp-b']);
});

test('a scope holds its items, merged ids included', () => {
  assert.deepEqual(scopeItems(topics, 'fr', ['tp-a'], items), [items[0], items[1]]);
  assert.deepEqual(scopeItems(topics, 'fr', ['tp-old'], items), [items[0], items[1]]);
  assert.deepEqual(liveScope(topics, ['tp-old', 'tp-a', 'tp-gone']), ['tp-a']);
  assert.deepEqual(scopeItems(topics, 'fr', ['tp-a', 'tp-b'], items), [items[0], items[1], items[4]]);
});

test('the scope is never widened by itself: too few items stay too few; only no scope is the whole subject', () => {
  assert.deepEqual(scopeItems(topics, 'fr', ['tp-m'], items), []); // a topic of another subject
  assert.deepEqual(scopeItems(topics, 'fr', [], items), [items[0], items[1], items[2], items[4]]);
  assert.equal(inScope(topics, ['tp-a'], undefined), false); // an item without a topic is outside a topic scope
  assert.equal(inScope(topics, [], undefined), true);
});

test("a sheet's topic: the one all its tasks come from now; a sheet whose tasks are gone, the one it was made with", () => {
  const now = [{ id: 't-1', topicId: 'tp-b' }, { id: 't-2', topicId: 'tp-a' }, { id: 't-3' }];
  const copy = (id: string, topicId?: string) => ({ id, ...(topicId ? { topicId } : {}) });
  // printed on tp-a, then t-1's material was moved to tp-b: the task as it is now counts (a variant like its base)
  assert.deepEqual(
    sheetTaskTopics({ tasks: [copy('t-1', 'tp-a'), copy('t-1~w1', 'tp-a'), copy('t-9', 'tp-a')] }, now),
    ['tp-b', 'tp-b', 'tp-a'],
  );
  assert.equal(
    sheetTopic(topics, { topicId: 'tp-a', tasks: [copy('t-1', 'tp-a'), copy('t-1~w2', 'tp-a')] }, now)?.id,
    'tp-b',
  );
  assert.equal(sheetTopic(topics, { tasks: [copy('t-2', 'tp-old'), copy('t-3')] }, now), undefined); // mixed: t-3 has no topic
  assert.equal(
    sheetTopic(topics, { topicId: 'tp-old', tasks: [copy('t-gone')] }, now)?.id,
    'tp-a',
    'all gone: the topic it was made with (merged ids lead on)',
  );
});

test('enough in a scope: a sheet needs 4 tasks, the flashcards a word, the screen one task or word', () => {
  assert.equal(scopeEnough('sheet', 3, 10), false);
  assert.equal(scopeEnough('sheet', 4, 0), true);
  assert.equal(scopeEnough('flashcards', 5, 0), false);
  assert.equal(scopeEnough('screen', 0, 1), true);
  assert.equal(scopeEnough('screen', 0, 0), false);
});

test('levels follow merges: a level of a merged topic counts for the one it went into, a level given there wins', () => {
  assert.deepEqual(liveLevels(topics, { 'tp-old': 'new' }), { 'tp-a': 'new' });
  assert.deepEqual(liveLevels(topics, { 'tp-old': 'new', 'tp-a': 'known' }), { 'tp-a': 'known' });
  assert.deepEqual(
    liveLevels(topics, { 'Wörter Familie': 'unsure' }),
    { 'Wörter Familie': 'unsure' },
    'a free line of an older goal stays',
  );
  assert.deepEqual(liveLevels(topics, undefined), {});
});

test("a goal's levels: only for the topics it is about now", () => {
  const levels = { 'tp-old': 'new', 'tp-b': 'known', 'tp-m': 'unsure' };
  assert.deepEqual(
    goalLevels(topics, { topicIds: ['tp-a'], topicLevels: levels }),
    { 'tp-a': 'new' },
    'tp-b and tp-m are no longer on the goal',
  );
  assert.deepEqual(goalLevels(topics, { topics: ['Wörter'], topicLevels: { Wörter: 'new', Weg: 'known' } }), {
    Wörter: 'new',
  });
});

test('a thin way offers the whole subject only when the subject has enough', () => {
  const tasks = [
    { subject: 'fr', topicId: 'tp-a' },
    { subject: 'fr', topicId: 'tp-b' },
    { subject: 'fr', topicId: 'tp-b' },
  ];
  const words = [{ subject: 'fr', topicId: 'tp-b' }];
  const ways = scopeWays(
    topics,
    'fr',
    ['tp-a'],
    { sheet: 'sheet', flashcards: 'flashcards', mixed: 'mixed' },
    tasks,
    words,
  );
  assert.deepEqual(ways.sheet, { thin: true, widen: false }); // 3 tasks in the subject: not enough for a sheet either
  assert.deepEqual(ways.flashcards, { thin: true, widen: true }); // a word in another topic
  assert.deepEqual(ways.mixed, { thin: false, widen: false });
  assert.deepEqual(scopeWays(topics, 'fr', [], { sheet: 'sheet' }, tasks, words).sheet, { thin: false, widen: false }); // the whole subject already
});
