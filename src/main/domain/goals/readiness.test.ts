import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalReadiness, type TopicReadiness } from './readiness.ts';

const topic = (over: Partial<TopicReadiness> = {}): TopicReadiness => ({
  topicId: 'tp-a',
  topic: 'Familie',
  total: 10,
  practised: 10,
  secure: 4,
  due: 2,
  dueSecure: 1,
  blocks: 0,
  recent: { right: 8, total: 10 },
  selfRating: null,
  ...over,
});
const passed = { right: 9, total: 10, date: '2026-12-10' };

test('readiness adds up the topics of the scope', () => {
  const r = goalReadiness({
    kind: 'exam',
    topics: [topic(), topic({ topicId: 'tp-b', total: 6, practised: 2, secure: 0, due: 1, dueSecure: 0, blocks: 1 })],
    practiceTest: null,
    finalPassMinutes: 20,
  });
  assert.deepEqual(
    [r.total, r.practised, r.secure, r.inProgress, r.neverPractised, r.due, r.dueSecure, r.blocks, r.finalPassMinutes],
    [16, 12, 4, 8, 4, 3, 1, 1, 20],
  );
  assert.deepEqual(r.missing, ['practise', 'blocks', 'practiceTest']);
  assert.equal(r.enough, false);
});

test('an exam is ready when all is practised, no block is open and the practice test had four of five right', () => {
  assert.equal(
    goalReadiness({ kind: 'exam', topics: [topic()], practiceTest: passed, finalPassMinutes: 10 }).enough,
    true,
  );
  const weak = goalReadiness({
    kind: 'exam',
    topics: [topic()],
    practiceTest: { right: 7, total: 10, date: '2026-12-10' },
    finalPassMinutes: 10,
  });
  assert.deepEqual(weak.missing, ['practiceTest']);
  const blocked = goalReadiness({
    kind: 'exam',
    topics: [topic({ blocks: 1 })],
    practiceTest: passed,
    finalPassMinutes: 10,
  });
  assert.deepEqual(blocked.missing, ['blocks']);
});

test('a project is ready when every item is secure, without a practice test', () => {
  const open = goalReadiness({ kind: 'topic', topics: [topic()], practiceTest: null, finalPassMinutes: 10 });
  assert.deepEqual(open.missing, ['secure']);
  const done = goalReadiness({
    kind: 'topic',
    topics: [topic({ secure: 10 })],
    practiceTest: null,
    finalPassMinutes: 10,
  });
  assert.equal(done.enough, true);
});

test('an empty scope is never ready', () => {
  const r = goalReadiness({ kind: 'topic', topics: [], practiceTest: null, finalPassMinutes: 0 });
  assert.deepEqual(r.missing, ['practise']);
});
