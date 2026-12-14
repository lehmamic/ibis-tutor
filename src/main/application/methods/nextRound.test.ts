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
  },
  states,
  today: TODAY,
});

const ids = (request: Partial<RoundRequest> = {}, states: ItemStates = {}) =>
  nextRound(source(states), { subjectId: 'fr', count: 10, ...request }).map((item) => item.id);

test('a round mixes words and tasks of the subject, easy first', () => {
  assert.deepEqual(ids(), ['w-1', 'w-2', 't-easy', 'w-b', 't-other', 't-hard']);
  assert.deepEqual(ids({ count: 2 }), ['w-1', 'w-2']);
});

test('the scope, the kind and a step with flashcards narrow the round', () => {
  assert.deepEqual(ids({ scope: { topicIds: ['tp-b'] } }), ['w-b', 't-other']);
  assert.deepEqual(ids({ only: 'task', scope: { topicIds: ['tp-a'] } }), ['t-easy', 't-hard']);
  assert.deepEqual(ids({ step: { kind: 'flashcards', focus: [] } }), ['w-1', 'w-2', 'w-b']);
});

test('the focus of a step narrows the tasks only when at least four match', () => {
  const s = source();
  const request = { subjectId: 'fr', step: { kind: 'practice', focus: ['Verben'] } };
  const verbs = ['v-1', 'v-2', 'v-3'].map((id) => task(id, { topic: 'Verben auf -er' }));
  const with3 = { ...s, content: { ...s.content, tasks: [...s.content.tasks, ...verbs] } };
  assert.equal(roundHolds(with3, request), 9);
  const with4 = { ...s, content: { ...s.content, tasks: [...with3.content.tasks, task('v-4', { topic: 'Verben' })] } };
  assert.deepEqual(
    nextRound(with4, { ...request, count: 10 }).map((item) => item.id),
    ['v-1', 'v-2', 'v-3', 'v-4'],
  );
});

test('a missed item comes first, due ones next, and a full round is filled up with items that still rest', () => {
  const states: ItemStates = {
    'w-1': { box: 3, streak: 0, last: TODAY },
    'w-2': { box: 2, streak: 0, last: '2026-01-01' },
    't-easy': { box: 1, streak: 0, last: TODAY, missed: true },
    't-hard': { box: 2, streak: 1, last: TODAY },
  };
  const round = nextRound(source(states), { subjectId: 'fr', scope: { topicIds: ['tp-a'] }, count: 10 });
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
  const round = nextRound({ ...s, topics }, { subjectId: 'fr', count: 4 });
  assert.deepEqual(new Set(round.map((item) => item.method.name)), new Set(['Letztes zuerst', 'Karteikasten']));
});

test('a word turns into a task to show and keeps its word id and topic', () => {
  const [first] = nextRound(source(), { subjectId: 'fr', count: 1 });
  assert.deepEqual([first.kind, first.task.wordId, first.task.topicId], ['word', 'w-1', 'tp-a']);
});
