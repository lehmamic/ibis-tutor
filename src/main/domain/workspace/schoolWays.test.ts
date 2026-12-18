import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote, STEP_QUESTION, STEP_WAY } from '../../../../test/fakes/sheetFeedback.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { SCHOOL_WAYS_MAX, schoolWayOf, schoolWayPhotos, schoolWays } from './schoolWays.ts';

const topics = [topic('tp-a'), topic('tp-b'), topic('tp-old', 'fr', { mergedInto: 'tp-a' })];

test('a topic gets its own ways, those of merged topics and those without a known topic', () => {
  const notes = [
    feedbackNote({ id: '1', topicId: 'tp-old', text: 'merged' }, { question: STEP_QUESTION }),
    feedbackNote({ id: '2', topicId: 'tp-b', text: 'other topic' }),
    feedbackNote({ id: '3', topicId: 'tp-gone', text: 'unknown topic' }),
    feedbackNote({ id: '4', subject: 'ma', text: 'other subject' }),
    feedbackNote({ id: '5', subject: undefined, text: 'every subject' }),
    feedbackNote({ id: '6', topicId: 'tp-a', text: 'hard' }, { reason: 'tooHard' }),
  ];
  const ways = schoolWays(notes, topics, { subjectId: 'fr', topicId: 'tp-a' });
  assert.deepEqual(ways.map((w) => w.way).sort(), ['every subject', 'merged', 'unknown topic']);
  assert.deepEqual(
    ways.find((w) => w.way === 'merged'),
    { topicId: 'tp-a', topic: 'tp-a', way: 'merged', question: STEP_QUESTION },
  );
});

test('the newest ways come first and the list is limited', () => {
  const notes = Array.from({ length: SCHOOL_WAYS_MAX + 2 }, (_, i) =>
    feedbackNote({ id: `n-${i}`, text: `way ${i}`, updated: `2026-12-${String(i + 1).padStart(2, '0')}` }),
  );
  const ways = schoolWays(notes, topics, { subjectId: 'fr' });
  assert.equal(ways.length, SCHOOL_WAYS_MAX);
  assert.equal(ways[0].way, `way ${SCHOOL_WAYS_MAX + 1}`);
});

test('a way shows at exactly its task, variants included', () => {
  const of = schoolWayOf([feedbackNote({}, { taskId: 't-1' })]);
  assert.deepEqual([of('t-1'), of('t-1~v2'), of('t-2')], [STEP_WAY, STEP_WAY, undefined]);
});

test('photos belong to one topic', () => {
  const notes = [
    feedbackNote({ topicId: 'tp-old' }, { photo: 'heft.jpg' }),
    feedbackNote({ topicId: 'tp-b' }, { photo: 'b.jpg' }),
  ];
  assert.deepEqual(schoolWayPhotos(notes, topics, 'tp-a'), ['heft.jpg']);
});
