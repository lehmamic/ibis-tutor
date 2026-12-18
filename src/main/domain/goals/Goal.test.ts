import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidError } from '../KidError.ts';
import { RuleError } from '../RuleError.ts';
import { Goal } from './Goal.ts';
import type { GoalProps } from './types.ts';

const TODAY = '2026-12-07';

const goal = (over: Partial<GoalProps> = {}): GoalProps => ({
  id: 'g1',
  title: 'Prüfung',
  subject: 'fr',
  kind: 'exam',
  targetDate: '2026-12-17',
  appointmentId: 'a1',
  scope: { topicIds: [] },
  status: 'active',
  created: TODAY,
  ...over,
});

test('a new exam needs a date in the future; a goal without a title gets one', () => {
  const base = { id: 'g', title: '', subject: 'fr', topics: [], topicIds: [], created: TODAY };
  assert.throws(
    () => Goal.create({ ...base, kind: 'exam' }, TODAY),
    (e) => e instanceof KidError && /Datum in der Zukunft/.test(e.message),
  );
  assert.throws(() => Goal.create({ ...base, kind: 'exam', date: TODAY }, TODAY), KidError);
  assert.equal(Goal.create({ ...base, kind: 'exam', date: '2026-12-08' }, TODAY).title, 'Prüfung');
  const topic = Goal.create({ ...base, kind: 'topic', topicIds: ['tp-1'] }, TODAY);
  assert.deepEqual([topic.title, topic.state.scope.topicIds, topic.state.status], ['Vorhaben', ['tp-1'], 'active']);
});

test("a goal's new date must exist and be in the future, and an exam keeps one", () => {
  const exam = Goal.restore(goal());
  assert.throws(() => exam.checkDate('12.12.2026', TODAY), /Dieses Datum gibt es nicht/);
  assert.throws(() => exam.checkDate(TODAY, TODAY), /in der Zukunft liegen/);
  assert.throws(() => exam.checkDate('', TODAY), /Prüfung braucht ein Datum/);
  Goal.restore(goal({ kind: 'topic' })).checkDate('', TODAY);
});

test('a step opened again: a topic goal done by its steps opens again; a dropped goal and the time after an exam stay closed', () => {
  const done = Goal.restore(goal({ kind: 'topic', status: 'done', targetDate: undefined }));
  done.openStep('s1', '2026-12-10');
  assert.equal(done.status, 'active');
  const dropped = Goal.restore(goal({ status: 'dropped' }));
  assert.throws(
    () => dropped.openStep('s1', '2026-12-10'),
    (e) => e instanceof RuleError && /beendet/.test(e.forKid) && /is dropped/.test(e.message),
  );
  const exam = Goal.restore(goal());
  assert.throws(
    () => exam.openStep('s1', '2026-12-17'),
    (e) =>
      e instanceof RuleError &&
      /nach der Prüfung/.test(e.forKid) &&
      /on or after the exam date 2026-12-17/.test(e.message),
  );
  exam.openStep('s1', '2026-12-16');
});

test('a goal keeps listening until someone changes it, and loses it with its subject', () => {
  const g = Goal.restore(goal({ scope: { topicIds: [], listening: true } }));
  g.change({ topicIds: ['tp-a'] });
  assert.equal(g.state.scope.listening, true);
  assert.equal(g.scopeAfter({ topicIds: [], listening: false }).listening, undefined);
  assert.equal(g.scopeAfter({ topicIds: [], subject: 'en' }).listening, undefined);
});
