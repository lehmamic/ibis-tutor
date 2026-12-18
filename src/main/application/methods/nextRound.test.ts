import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../test/fakes/goals.ts';
import { ibisTask } from '../../../../test/fakes/ibis.ts';
import { sampleMethod, testMethods } from '../../../../test/fakes/methods.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import { nextRound, roundHolds, type RoundRequest } from './nextRound.ts';

const word = (id: string, topicId = 'tp-a') => ({ id, subject: 'fr', question: id, answer: 'sol-' + id, topicId });
const task = (id: string, over = {}) => ({ ...ibisTask(id, 'tp-a'), ...over });

const source = (states: ItemStates = {}) => ({
  methods: testMethods,
  topics: [topic('tp-a'), topic('tp-b'), topic('tp-m', 'ma')],
  content: {
    tasks: [
      task('t-hard', { level: 4 }),
      task('t-easy', { level: 1 }),
      task('t-other', { topicId: 'tp-b' }),
      ibisTask('t-ma', 'tp-m', 'ma'),
    ],
    words: [word('w-1'), word('w-2'), word('w-b', 'tp-b')],
    subjects: [{ id: 'fr' }, { id: 'ma' }],
  },
  states,
  today: TODAY,
});

const ids = (request: Partial<RoundRequest> = {}, states: ItemStates = {}) =>
  nextRound(source(states), { subjectId: 'fr', count: 10, ...request }).items.map((item) => item.id);

test('a round mixes words and tasks of the subject, takes the topics in turns, easy first in each', () => {
  assert.deepEqual(ids(), ['w-1', 'w-b', 'w-2', 't-other', 't-easy', 't-hard']);
  assert.deepEqual(ids({ count: 2 }), ['w-1', 'w-b']);
});

test('the scope, the kind and a step with flashcards narrow the round', () => {
  assert.deepEqual(ids({ scope: { topicIds: ['tp-b'] } }), ['w-b', 't-other']);
  assert.deepEqual(ids({ only: 'task', scope: { topicIds: ['tp-a'] } }), ['t-easy', 't-hard']);
  assert.deepEqual(ids({ step: { kind: 'flashcards', focus: [] } }), ['w-1', 'w-b', 'w-2']);
});

test('a final pass over a scope with tasks and words brings both', () => {
  const round = ids({ step: { kind: 'finalPass', focus: [] }, scope: { topicIds: ['tp-a'] } });
  assert.deepEqual([...round].sort(), ['t-easy', 't-hard', 'w-1', 'w-2']);
});

test('the focus of a step brings its tasks first and never shortens the round', () => {
  const s = source();
  const request = { subjectId: 'fr', step: { kind: 'practice', focus: ['Verben'] } };
  const withVerbs = (n: number) => {
    const verbs = Array.from({ length: n }, (_, i) => task(`v-${i + 1}`, { topic: 'Verben auf -er' }));
    return { ...s, content: { ...s.content, tasks: [...s.content.tasks, ...verbs] } };
  };
  const first = (n: number, count: number) =>
    nextRound(withVerbs(n), { ...request, count }).items.map((item) => item.id);
  assert.equal(roundHolds(withVerbs(4), request), 10);
  assert.equal(first(4, 8).length, 8);
  assert.deepEqual(first(4, 8).slice(0, 5), ['v-1', 'v-2', 'v-3', 'v-4', 'w-1']);
  assert.deepEqual(first(1, 2), ['v-1', 'w-1'], 'one is enough to go first');
  assert.equal(first(4, 20).length, 10, 'the whole subject stays in the round');
});

test('what is asked for wins over the kind of the step', () => {
  assert.deepEqual(ids({ only: 'task', step: { kind: 'flashcards', focus: [] } }), ['t-easy', 't-other', 't-hard']);
});

test('a missed item comes first, due ones next, and a full round is filled up with items that still rest', () => {
  const states: ItemStates = {
    'w-1': { box: 3, streak: 0, last: TODAY },
    'w-2': { box: 2, streak: 0, last: '2026-01-01' },
    't-easy': { box: 1, streak: 0, last: TODAY, missed: true },
    't-hard': { box: 2, streak: 1, last: TODAY },
  };
  const round = nextRound(source(states), { subjectId: 'fr', scope: { topicIds: ['tp-a'] }, count: 10 }).items;
  assert.deepEqual(
    round.map((item) => [item.id, item.reason, item.method.name]),
    [
      ['t-easy', 'again after a mistake', 'Karteikasten'],
      ['w-2', 'due', 'Karteikasten'],
      ['t-hard', 'filled up', 'Karteikasten'],
      ['w-1', 'filled up', 'Karteikasten'],
    ],
  );
});

test('each topic brings the items its own method picks', () => {
  const s = source();
  const topics = [topic('tp-a', 'fr', { method: sampleMethod.id }), topic('tp-b')];
  const round = nextRound({ ...s, topics }, { subjectId: 'fr', count: 4 }).items;
  assert.deepEqual(new Set(round.map((item) => item.method.name)), new Set(['Letztes zuerst', 'Karteikasten']));
});

test('a word turns into a task to show and keeps its word id and topic', () => {
  const [first] = nextRound(source(), { subjectId: 'fr', count: 1 }).items;
  assert.deepEqual([first.kind, first.task.wordId, first.task.topicId], ['word', 'w-1', 'tp-a']);
});

const SECURE = { box: 5, streak: 0, last: TODAY, counted: TODAY };

test('a round names the learning phase of each topic and of each item', () => {
  const states: ItemStates = { 'w-b': SECURE, 't-other': SECURE };
  const round = nextRound(source(states), { subjectId: 'fr', count: 10 });
  assert.deepEqual(round.phases, [
    { topicId: 'tp-a', topic: 'tp-a', phase: 'overview', label: 'Überblick' },
    { topicId: 'tp-b', topic: 'tp-b', phase: 'maintain', label: 'Halten' },
  ]);
  assert.equal(round.items.find((i) => i.id === 'w-b')?.phase, 'maintain');
});

test('a topic chosen alone in the phase Halten is mixed with the other topics of its subject, a goal or step never', () => {
  const states: ItemStates = { 'w-b': SECURE, 't-other': SECURE };
  const oneTopic = { topicIds: ['tp-b'] };
  const alone = nextRound(source(states), { subjectId: 'fr', scope: oneTopic, count: 10, topicAlone: true });
  assert.deepEqual(
    new Set(alone.items.map((i) => i.id)),
    new Set(['w-1', 'w-2', 't-easy', 't-hard', 'w-b', 't-other']),
  );
  assert.deepEqual(
    alone.items.slice(-2).map((i) => i.reason),
    ['filled up', 'filled up'],
  );
  assert.deepEqual(
    nextRound(source(states), { subjectId: 'fr', scope: oneTopic, count: 10 })
      .items.map((i) => i.id)
      .sort(),
    ['t-other', 'w-b'],
  );
  const limited = { topicIds: ['tp-b'], limit: { kinds: ['words' as const] } };
  assert.deepEqual(
    nextRound(source(states), { subjectId: 'fr', scope: limited, count: 10, topicAlone: true }).items.map((i) => i.id),
    ['w-b'],
  );
  const stepped = nextRound(source(states), {
    subjectId: 'fr',
    scope: oneTopic,
    step: { kind: 'practice', focus: [] },
    count: 10,
    topicAlone: true,
  });
  assert.deepEqual(stepped.items.map((i) => i.id).sort(), ['t-other', 'w-b']);
});

test('prior knowledge and a «kann ich» without answers come later, but still come', () => {
  const s = source();
  const round = nextRound(
    { ...s, known: new Set(['w-1']), ratings: { 'tp-b': { level: 'known', date: TODAY } } },
    { subjectId: 'fr', count: 10 },
  );
  const ids = round.items.map((i) => i.id);
  assert.ok(ids.indexOf('w-1') > ids.indexOf('w-2'), ids.join());
  assert.ok(ids.indexOf('w-b') > ids.indexOf('t-hard'), ids.join());
  assert.equal(ids.length, 6);
});

test('withheld tasks are in no round and do not count', () => {
  const withheld = { ...source(), withheld: new Set(['t-easy']) };
  const request = { subjectId: 'fr', only: 'task' as const, count: 10 };
  assert.deepEqual(
    nextRound(withheld, request).items.map((item) => item.id),
    ['t-hard', 't-other'],
  );
  assert.equal(roundHolds(withheld, request), roundHolds(source(), request) - 1);
});
