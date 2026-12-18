import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  inLimit,
  inScope,
  inTopics,
  liveLevels,
  liveScope,
  practiceScope,
  sameTopic,
  scopeEnough,
  scopeItems,
  scopeWays,
  subjectScope,
  WHOLE_SUBJECT,
} from './scope.ts';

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
  { id: '5', subject: 'fr', topicId: 'tp-b', materialId: 'm-1' },
];

const g = (topicIds: string[], extra: object = {}) => ({ scope: { topicIds }, ...extra });

test("the scope: a step's own topic, else its goal's topics, else the whole subject", () => {
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-a' }, g(['tp-a', 'tp-b'])), {
    topicIds: ['tp-a'],
    listening: false,
  });
  assert.deepEqual(practiceScope(topics, {}, g(['tp-a', 'tp-b'])), { topicIds: ['tp-a', 'tp-b'], listening: false });
  assert.deepEqual(practiceScope(topics, undefined, g(['tp-b'])), { topicIds: ['tp-b'], listening: false });
  assert.deepEqual(practiceScope(topics, {}, {}), { topicIds: [] });
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-old' }, g(['tp-a', 'tp-b'])), {
    topicIds: ['tp-a'],
    listening: false,
  });
});

test('a goal practises only topics of its own subject', () => {
  assert.deepEqual(practiceScope(topics, undefined, g(['tp-a', 'tp-m'], { subject: 'fr' })), {
    topicIds: ['tp-a'],
    listening: false,
  });
});

test("a step whose topic is gone practises its goal's topics, never the whole subject by itself", () => {
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-gone' }, g(['tp-a', 'tp-b'])), {
    topicIds: ['tp-a', 'tp-b'],
    listening: false,
  });
});

test("a step keeps its goal's resolved limit; an open limit (only the kid's words) narrows nothing yet", () => {
  const limited = { scope: { topicIds: ['tp-a', 'tp-b'], limit: { text: 'nur Voci', kinds: ['words' as const] } } };
  assert.deepEqual(practiceScope(topics, { topicId: 'tp-b' }, limited), {
    topicIds: ['tp-b'],
    limit: { kinds: ['words'] },
    listening: false,
  });
  const open = { scope: { topicIds: ['tp-a'], limit: { text: 'nur Voci' } } };
  assert.deepEqual(practiceScope(topics, undefined, open), { topicIds: ['tp-a'], listening: false });
});

test('a limit: all its filters must hold, one value of a filter is enough; a task made from a word counts as a word', () => {
  const word = { topicId: 'tp-a', materialId: 'm-1', topic: 'Familie' };
  assert.equal(inLimit(undefined, word, 'word'), true);
  assert.equal(inLimit({ kinds: ['words'] }, word, 'word'), true);
  assert.equal(inLimit({ kinds: ['words'] }, word, 'task'), false);
  assert.equal(inLimit({ kinds: ['words'] }, { ...word, wordId: 'w-1' }, 'task'), true);
  assert.equal(inLimit({ materialIds: ['m-2', 'm-1'] }, word, 'word'), true);
  assert.equal(inLimit({ materialIds: ['m-2'] }, word, 'word'), false);
  assert.equal(inLimit({ tags: ['familie'] }, word, 'word'), true, 'tags match without case');
  assert.equal(inLimit({ kinds: ['words'], tags: ['Zahlen'] }, word, 'word'), false);
  assert.equal(inLimit({ materialIds: [] }, word, 'word'), false, 'a broken, empty filter matches nothing');
});

test('a scope holds its items, merged ids included', () => {
  const s = (topicIds: string[]) => ({ topicIds });
  assert.deepEqual(scopeItems(topics, 'fr', s(['tp-a']), items, 'task'), [items[0], items[1]]);
  assert.deepEqual(scopeItems(topics, 'fr', s(['tp-old']), items, 'task'), [items[0], items[1]]);
  assert.deepEqual(liveScope(topics, ['tp-old', 'tp-a', 'tp-gone']), ['tp-a']);
  assert.deepEqual(scopeItems(topics, 'fr', s(['tp-a', 'tp-b']), items, 'task'), [items[0], items[1], items[4]]);
  assert.deepEqual(
    scopeItems(topics, 'fr', { topicIds: ['tp-a', 'tp-b'], limit: { materialIds: ['m-1'] } }, items, 'task'),
    [items[4]],
  );
});

test('the scope is never widened by itself: too few items stay too few; only no scope is the whole subject', () => {
  assert.deepEqual(scopeItems(topics, 'fr', { topicIds: ['tp-m'] }, items, 'task'), []);
  assert.deepEqual(scopeItems(topics, 'fr', WHOLE_SUBJECT, items, 'task'), [items[0], items[1], items[2], items[4]]);
  assert.deepEqual(scopeItems(topics, 'fr', { topicIds: [], limit: { kinds: ['words'] } }, items, 'task'), []);
  assert.equal(inTopics(topics, ['tp-a'], undefined), false);
  assert.equal(inTopics(topics, [], undefined), true);
  assert.equal(inScope(topics, { topicIds: [], limit: { tags: ['x'] } }, {}, 'task'), false);
});

test('enough in a scope: a sheet needs 4 items, the flashcards a word, the screen one task or word', () => {
  assert.equal(scopeEnough('sheet', 3, 0), false);
  assert.equal(scopeEnough('sheet', 3, 1), true);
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

test('a thin way offers the whole subject only when the subject has enough', () => {
  const tasks = [
    { subject: 'fr', topicId: 'tp-a' },
    { subject: 'fr', topicId: 'tp-b' },
    { subject: 'fr', topicId: 'tp-b' },
  ];
  const words = [{ subject: 'fr', topicId: 'tp-b' }];
  assert.deepEqual(scopeWays(topics, 'fr', { topicIds: ['tp-a'] }, { sheet: 'sheet' }, tasks, []).sheet, {
    thin: true,
    widen: false,
  });
  const ways = scopeWays(
    topics,
    'fr',
    { topicIds: ['tp-a'] },
    { sheet: 'sheet', flashcards: 'flashcards', mixed: 'mixed' },
    tasks,
    words,
  );
  assert.deepEqual(ways.sheet, { thin: true, widen: true }, 'words count for a sheet too');
  assert.deepEqual(ways.flashcards, { thin: true, widen: true });
  assert.deepEqual(ways.mixed, { thin: false, widen: false });
  assert.deepEqual(
    scopeWays(topics, 'fr', { topicIds: ['tp-b'], limit: { kinds: ['words'] } }, { mixed: 'mixed' }, tasks, words)
      .mixed,
    { thin: true, widen: true },
    'a limit to words leaves no tasks for a mixed practice',
  );
  assert.deepEqual(scopeWays(topics, 'fr', WHOLE_SUBJECT, { sheet: 'sheet' }, tasks, words).sheet, {
    thin: false,
    widen: false,
  });
});

test('two ids are the same topic when they lead to the same live topic', () => {
  assert.equal(sameTopic(topics, 'tp-old', 'tp-a'), true);
  assert.equal(sameTopic(topics, 'tp-a', 'tp-b'), false);
  assert.equal(sameTopic(topics, 'tp-gone', 'tp-gone'), false);
});

test('the subject scope follows merges, keeps only topics of the subject and drops unknown ids and repeats', () => {
  const book = [
    { id: 'a', subject: 'fr' },
    { id: 'old', subject: 'fr', mergedInto: 'a' },
    { id: 'm', subject: 'ma' },
  ];
  assert.deepEqual(subjectScope(book, 'fr', ['old', 'a', 'm', 'gone', undefined]), ['a']);
  assert.deepEqual(subjectScope(book, 'ma', ['m', 'm']), ['m']);
});

test('a goal includes listening only when it says so; without a goal the subject decides', () => {
  const heard = { scope: { topicIds: ['tp-a'], listening: true } };
  assert.deepEqual(practiceScope(topics, undefined, heard), { topicIds: ['tp-a'], listening: true });
  assert.equal(practiceScope(topics, undefined, g(['tp-a'])).listening, false);
  assert.equal('listening' in practiceScope(topics, { topicId: 'tp-a' }, undefined), false);
});
