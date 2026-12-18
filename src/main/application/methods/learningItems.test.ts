import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRENCH, heardWord, listeningQuestion } from '../../../../test/fakes/listening.ts';
import { testMethods } from '../../../../test/fakes/methods.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { type LearningContent, learningItems, listeningIn } from './learningItems.ts';
import { nextRound, roundHolds, type RoundRequest } from './nextRound.ts';
import { answeredTopics } from './recordAnswers.ts';

const TODAY = '2026-12-07';
const PRACTISED = { box: 1, streak: 0, last: '2026-12-06' };
const content = (listening: boolean): LearningContent => ({
  words: [
    heardWord('w1', 'der Wald', 'la forêt'),
    { id: 'w2', subject: 'fr', question: 'x', answer: 'y', topicId: 'tp-a' },
  ],
  tasks: [listeningQuestion('q1'), listeningQuestion('t1', { listen: undefined }), listeningQuestion('q2')],
  subjects: [{ id: 'fr', languages: [FRENCH], listening }],
});
const idsOf = (c: LearningContent) => learningItems(c).map((i) => i.id);

test('listening off: the items are the words and tasks as before', () => {
  assert.deepEqual(idsOf(content(false)), ['w1', 'w2', 't1']);
});

test('listening on: a word with a spoken side has two more items, and the texts join in', () => {
  assert.deepEqual(idsOf(content(true)), ['w1', 'w2', 'w1~hear-write', 'w1~hear-meaning', 'q1', 't1', 'q2']);
});

test('a scope can take listening away, never add it', () => {
  const on = content(true).subjects;
  assert.equal(listeningIn(on, { listening: false })[0].listening, false);
  assert.equal(listeningIn(on, { listening: true })[0].listening, true);
  assert.equal(listeningIn(on, undefined)[0].listening, true);
  assert.equal(listeningIn(content(false).subjects, { listening: true })[0].listening, false);
});

test('an answer by ear still counts when listening was turned off meanwhile', () => {
  const groups = answeredTopics(testMethods, [topic('tp-a')], content(false), [
    { itemId: 'w1~hear-write', correct: true },
  ]);
  assert.deepEqual(
    groups[0].items.map((i) => i.id),
    ['w1', 'w2', 't1', 'w1~hear-write'],
  );
});

const round = (request: Partial<RoundRequest>, listening = true) =>
  nextRound(
    {
      methods: testMethods,
      topics: [topic('tp-a')],
      content: content(listening),
      states: { w1: PRACTISED, t1: PRACTISED },
      today: TODAY,
    },
    { subjectId: 'fr', count: 20, ...request },
  ).items;

test('the questions of one text stay together in a round', () => {
  const ids = round({ only: 'task' }).map((i) => i.id);
  assert.equal(Math.abs(ids.indexOf('q1') - ids.indexOf('q2')), 1, ids.join());
});

test('a goal without listening, and paper, get no listening item; both do not change what the topic holds', () => {
  const byEar = (items: ReturnType<typeof round>) => items.filter((i) => i.task.listen).length;
  assert.equal(byEar(round({})), 4);
  assert.equal(byEar(round({ scope: { topicIds: ['tp-a'], listening: false } })), 0);
  assert.equal(byEar(round({ forPaper: true })), 0);
  assert.equal(byEar(round({}, false)), 0);
  const source = { topics: [topic('tp-a')], content: content(true) };
  assert.equal(roundHolds(source, { subjectId: 'fr' }), 5);
  assert.equal(roundHolds(source, { subjectId: 'fr', forPaper: true }), 3);
});
