import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chooseArea, choseNothing } from './practiceArea.ts';

const none = { stepsToday: [], examsWithGaps: [], currentTopics: [], missionTopics: [] };

test('a step of today comes first, then an exam with gaps, the current topic and the mission', () => {
  const all = { stepsToday: ['st-1'], examsWithGaps: ['g-1'], currentTopics: ['tp-c'], missionTopics: ['tp-m'] };
  assert.deepEqual(chooseArea(all), { stepId: 'st-1' });
  assert.deepEqual(chooseArea({ ...all, stepsToday: [] }), { goalId: 'g-1' });
  assert.deepEqual(chooseArea({ ...none, currentTopics: ['tp-c'], missionTopics: ['tp-m'] }), { topicId: 'tp-c' });
  assert.deepEqual(chooseArea({ ...none, missionTopics: ['tp-m'] }), { topicId: 'tp-m' });
});

test('without any of them the whole subject stays', () => {
  assert.equal(chooseArea(none), undefined);
});

test('only a start without any choice gets an area: the kid can always choose', () => {
  assert.equal(choseNothing({}), true);
  assert.equal(choseNothing({ topicId: 'tp-a' }), false);
  assert.equal(choseNothing({ goalId: 'g-1' }), false);
  assert.equal(choseNothing({ stepId: 's-1' }), false);
  assert.equal(choseNothing({ wholeSubject: true }), false);
});
