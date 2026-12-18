import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic } from '../../../../test/fakes/topics.ts';
import { daysBetween } from '../../../shared/contracts/dates.ts';
import { eventText } from '../../application/conversation/eventText.ts';
import { FlashcardBox } from './FlashcardBox.ts';
import type { TopicItems } from './itemGroups.ts';
import { LearningStates } from './LearningStates.ts';

const TODAY = '2026-12-14';
const method = new FlashcardBox(daysBetween);
const topics = (...ids: string[]): TopicItems[] => [
  { topic: topic('tp-a'), method, items: ids.map((id) => ({ id, kind: 'word', level: 1, topicId: 'tp-a' })) },
];
const right = (itemId: string) => ({ itemId, correct: true });
const wrong = (itemId: string) => ({ itemId, correct: false });
const almostSecure = { box: 4, streak: 2, last: '2026-12-07' };

test('three right answers in one session all count in the first compartment', () => {
  const learning = LearningStates.restore('kim', {});
  learning.record({
    answers: [right('a'), right('a'), right('a')],
    topics: topics('a'),
    today: TODAY,
    session: 'run-1',
  });
  assert.deepEqual(learning.states.a, { box: 2, streak: 0, last: TODAY, counted: TODAY, session: 'run-1' });
});

test('answers count in their order: right after wrong starts a new streak', () => {
  const learning = LearningStates.restore('kim', { a: { box: 3, streak: 1, last: '2026-12-01' } });
  learning.record({ answers: [wrong('a'), right('a')], topics: topics('a'), today: TODAY });
  assert.deepEqual(learning.states.a, { box: 1, streak: 1, last: TODAY, counted: TODAY, top: 3 });
});

test('the same session changes an item only once, another session changes it again', () => {
  const learning = LearningStates.restore('kim', {});
  const run = { answers: [right('a'), right('a')], topics: topics('a'), today: TODAY, session: 'run-1' };
  learning.record(run);
  const once = learning.states;
  learning.record(run);
  assert.deepEqual(learning.states, once);
  learning.record({ ...run, answers: [wrong('a')], session: 'run-2' });
  assert.equal(learning.states.a.streak, 0);
});

test('a topic that becomes secure as a whole is told once, with its evidence', () => {
  const secure = { box: 5, streak: 0, last: '2026-12-01' };
  const learning = LearningStates.restore('kim', { a: secure, b: almostSecure });
  learning.record({ answers: [right('b')], topics: topics('a', 'b'), today: TODAY });
  const events = learning.takeEvents();
  assert.deepEqual(events, [
    {
      type: 'TopicSecured',
      topicId: 'tp-a',
      name: topic('tp-a').name,
      subject: topic('tp-a').subject,
      items: 2,
      method: 'Karteikasten',
    },
  ]);
  assert.match(eventText(events[0])!, /add_learning_record/);
  learning.record({ answers: [right('a')], topics: topics('a', 'b'), today: TODAY });
  assert.deepEqual(learning.takeEvents(), []);
});

test('a topic with an item that is not secure yet is not told', () => {
  const learning = LearningStates.restore('kim', { b: almostSecure });
  learning.record({ answers: [right('b')], topics: topics('a', 'b'), today: TODAY });
  assert.deepEqual(learning.takeEvents(), []);
});

test('answers to items that are gone change nothing and a broken file gives empty states', () => {
  const learning = LearningStates.restore('kim', null);
  learning.record({ answers: [right('gone')], topics: topics('a'), today: TODAY });
  assert.deepEqual(learning.toFiles(), { states: {} });
});

test('a round reports the boxes climbed, the items and topics that became secure, and the secure words', () => {
  const learning = LearningStates.restore('kim', { a: { box: 5, streak: 0, last: '2026-12-01' }, b: almostSecure });
  const progress = learning.record({
    answers: [right('b'), right('c'), right('c'), right('c')],
    topics: topics('a', 'b', 'c'),
    today: TODAY,
    session: 'run-1',
  });
  assert.deepEqual(progress, { boxMoves: 2, newlySecure: 1, securedTopicIds: [], secureWords: 2 });
});

test('a topic that becomes secure counts once', () => {
  const learning = LearningStates.restore('kim', { a: { box: 5, streak: 0, last: '2026-12-01' }, b: almostSecure });
  const progress = learning.record({ answers: [right('b')], topics: topics('a', 'b'), today: TODAY });
  assert.deepEqual(progress, { boxMoves: 1, newlySecure: 1, securedTopicIds: ['tp-a'], secureWords: 2 });
});

test('climbing back to a box reached before is no progress, and a rerun of the session reports nothing', () => {
  const fallen = { box: 1, streak: 2, last: '2026-12-10', top: 3 };
  const learning = LearningStates.restore('kim', { a: fallen });
  const run = { answers: [right('a')], topics: topics('a'), today: TODAY, session: 'run-1' };
  assert.deepEqual(learning.record(run), { boxMoves: 0, newlySecure: 0, securedTopicIds: [], secureWords: 0 });
  assert.deepEqual([learning.states.a.box, learning.states.a.top], [2, 3]);
  assert.equal(learning.record(run).boxMoves, 0);
});

test('a mistake is never negative progress', () => {
  const learning = LearningStates.restore('kim', { a: almostSecure });
  const progress = learning.record({ answers: [wrong('a')], topics: topics('a'), today: TODAY });
  assert.deepEqual(progress, { boxMoves: 0, newlySecure: 0, securedTopicIds: [], secureWords: 0 });
});

test('a direction learns on its own, and a badge for words counts words only', () => {
  const learning = LearningStates.restore('kim', {
    a: almostSecure,
    'a~hear-write': almostSecure,
  });
  const [entry] = topics('a');
  const heard = { ...entry.items[0], id: 'a~hear-write', heardWordId: 'a' };
  const withHeard = [{ ...entry, items: [...entry.items, heard] }];
  const before = learning.states.a;
  learning.record({ answers: [right('a~hear-write')], topics: withHeard, today: TODAY, session: 'run-1' });
  assert.deepEqual(learning.states.a, before);
  assert.equal(learning.states['a~hear-write'].last, TODAY);
  learning.record({ answers: [right('a')], topics: withHeard, today: TODAY, session: 'run-1' });
  const secured = learning.takeEvents().filter((e) => /Secure/.test(e.type));
  assert.ok(
    secured.every((e) => !JSON.stringify(e).includes('hear-write')),
    JSON.stringify(secured),
  );
});
