import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GoalBook } from '../goals/GoalBook.ts';
import type { GoalProps, PlanStepProps } from '../goals/types.ts';
import { TopicBook } from '../topics/TopicBook.ts';
import type { TopicProps } from '../topics/types.ts';
import { resolvePracticeStart } from './practiceStart.ts';

const KID = 'kim';

const topic = (id: string, subject = 'fr', extra: Partial<TopicProps> = {}): TopicProps => ({
  id,
  subject,
  name: id,
  status: 'active',
  created: '2026-12-01',
  ...extra,
});

const goal = (id: string, extra: Partial<GoalProps> = {}): GoalProps => ({
  id,
  title: id,
  subject: 'fr',
  kind: 'topic',
  scope: { topicIds: [] },
  status: 'active',
  created: '2026-12-01',
  ...extra,
});

const step = (id: string, extra: Partial<PlanStepProps> = {}): PlanStepProps => ({
  id,
  subject: 'fr',
  date: '2026-12-10',
  minutes: 10,
  kind: 'practice',
  title: id,
  focus: [],
  status: 'open',
  ...extra,
});

function facts() {
  return {
    book: TopicBook.restore(KID, [
      topic('tp-a'),
      topic('tp-b'),
      topic('tp-old', 'fr', { mergedInto: 'tp-a' }),
      topic('tp-m', 'ma'),
      topic('tp-lost', 'gone'),
    ]),
    goals: GoalBook.restore(KID, {
      goals: [
        goal('g-1', { scope: { topicIds: ['tp-a', 'tp-b'] } }),
        goal('g-dropped', { status: 'dropped' }),
        goal('g-ma', { subject: 'ma' }),
      ],
      plan: [step('s-1', { goalId: 'g-1', topicId: 'tp-b' }), step('s-2', { goalId: 'g-1' })],
      appointments: [],
    }),
    subjects: [{ id: 'fr' }, { id: 'ma' }],
  };
}

test('a step gives its topic, its goal and its subject', () => {
  const start = resolvePracticeStart({ stepId: 's-1' }, facts());
  assert.deepEqual(
    [start.subject?.id, start.step?.id, start.scope.topicIds, start.goalId],
    ['fr', 's-1', ['tp-b'], 'g-1'],
  );
});

test('a step without a topic falls back to the topics of its goal', () => {
  assert.deepEqual(resolvePracticeStart({ stepId: 's-2' }, facts()).scope.topicIds, ['tp-a', 'tp-b']);
});

test('a goal gives its topics, a topic gives itself after a merge', () => {
  assert.deepEqual(resolvePracticeStart({ goalId: 'g-1' }, facts()).scope.topicIds, ['tp-a', 'tp-b']);
  const merged = resolvePracticeStart({ topicId: 'tp-old' }, facts());
  assert.deepEqual([merged.subject?.id, merged.scope.topicIds, merged.goalId], ['fr', ['tp-a'], undefined]);
});

test('the whole subject has no scope and counts for no goal', () => {
  const start = resolvePracticeStart({ stepId: 's-1', wholeSubject: true }, facts());
  assert.deepEqual([start.step?.id, start.scope, start.goalId], ['s-1', { topicIds: [] }, undefined]);
});

test('a step wins over a topic, a topic wins over a dropped goal', () => {
  assert.equal(resolvePracticeStart({ stepId: 's-1', topicId: 'tp-a' }, facts()).topic, undefined);
  const start = resolvePracticeStart({ goalId: 'g-dropped', topicId: 'tp-a' }, facts());
  assert.deepEqual([start.goal, start.scope], [undefined, { topicIds: ['tp-a'] }]);
});

test('a topic wins over an active goal of the same subject', () => {
  const start = resolvePracticeStart({ goalId: 'g-1', topicId: 'tp-a' }, facts());
  assert.deepEqual([start.goal, start.goalId, start.scope], [undefined, undefined, { topicIds: ['tp-a'] }]);
});

test('a subject alone gives no scope, no subject gives nothing', () => {
  assert.deepEqual(resolvePracticeStart({ subjectId: 'fr' }, facts()).scope, { topicIds: [] });
  assert.equal(resolvePracticeStart({}, facts()).subject, undefined);
});

test('what is gone or belongs elsewhere is refused with a text for the kid', () => {
  const fails = (request: object, text: RegExp) => assert.throws(() => resolvePracticeStart(request, facts()), text);
  fails({ stepId: 's-gone' }, /Diesen Schritt gibt es nicht mehr/);
  fails({ stepId: 's-1', subjectId: 'ma' }, /Diesen Schritt gibt es nicht mehr/);
  fails({ goalId: 'g-dropped' }, /Dieses Ziel gibt es nicht mehr/);
  fails({ goalId: 'g-1', subjectId: 'ma' }, /Dieses Ziel gehört zu einem anderen Fach/);
  fails({ topicId: 'tp-gone' }, /Dieses Thema gibt es nicht mehr/);
  fails({ topicId: 'tp-m', subjectId: 'fr' }, /Dieses Thema gehört zu einem anderen Fach/);
  fails({ topicId: 'tp-lost' }, /Das Fach dieses Themas gibt es nicht mehr/);
  fails({ subjectId: 'de' }, /Dieses Fach gibt es nicht mehr/);
});
