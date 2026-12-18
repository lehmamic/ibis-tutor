import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { FRENCH, listeningQuestion } from '../../../../../test/fakes/listening.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { GoalProps, PlanStepProps } from '../../../domain/goals/types.ts';
import { GetGoalReadinessQueryHandler } from './GetGoalReadiness.ts';

const exam = (id: string, over: Partial<GoalProps> = {}): GoalProps => ({
  id,
  title: id,
  subject: 'fr',
  kind: 'exam',
  targetDate: addDays(TODAY, 6),
  scope: { topicIds: ['tp-a'] },
  status: 'active',
  created: TODAY,
  ...over,
});

const test80: PlanStepProps = {
  id: 's-test',
  goalId: 'g-1',
  subject: 'fr',
  date: addDays(TODAY, -1),
  minutes: 20,
  kind: 'practiceTest',
  title: 'Probeprüfung',
  focus: [],
  status: 'done',
  result: { right: 8, total: 10 },
};

test('readiness per active goal: two exams of a subject share the learning state, only one had its practice test', async () => {
  const w = ibisWorld();
  w.goals.seed(KID, {
    goals: [
      exam('g-1'),
      exam('g-2', { targetDate: addDays(TODAY, 20) }),
      exam('g-old', { status: 'done' }),
      exam('g-project', { kind: 'topic', targetDate: undefined }),
    ],
    plan: [test80],
  });
  const practised = { box: 2, streak: 0, last: addDays(TODAY, -1) };
  w.record.content.states = { a1: practised, a2: practised, 'w-a': { box: 5, streak: 0, last: TODAY } };
  const view = await new GetGoalReadinessQueryHandler(w.deps).handle({ kidId: KID });
  assert.deepEqual(Object.keys(view).sort(), ['g-1', 'g-2', 'g-project']);
  const one = view['g-1'];
  assert.deepEqual(
    [one.total, one.practised, one.secure, one.inProgress, one.neverPractised, one.blocks],
    [3, 3, 1, 2, 0, 0],
  );
  assert.deepEqual(one.practiceTest, { right: 8, total: 10, date: addDays(TODAY, -1) });
  assert.deepEqual([one.enough, one.missing], [true, []]);
  assert.ok(one.finalPassMinutes > 0);
  assert.deepEqual(
    [view['g-2'].practised, view['g-2'].enough, view['g-2'].missing],
    [3, false, ['practiceTest']],
    'the other exam sees the same learning state',
  );
  assert.deepEqual(view['g-project'].missing, ['secure']);
  assert.deepEqual(
    one.topics.map((t) => [t.topicId, t.total]),
    [['tp-a', 3]],
  );
});

test('listening questions add minutes to the final pass only while listening is on', async () => {
  const w = ibisWorld();
  w.goals.seed(KID, { goals: [exam('g-1', { scope: { topicIds: ['tp-a'], listening: true } }), exam('g-quiet')] });
  const { content } = w.record;
  const minutes = async () => {
    const view = await new GetGoalReadinessQueryHandler(w.deps).handle({ kidId: KID });
    return [view['g-1'].finalPassMinutes, view['g-quiet'].finalPassMinutes];
  };
  const hearing = (listening: boolean) =>
    content.subjects.map((s) => (s.id === 'fr' ? { ...s, languages: [FRENCH], listening } : s));
  const [without] = await minutes();
  content.tasks = [...content.tasks, ...Array.from({ length: 20 }, (_, i) => listeningQuestion(`h-${i}`))];
  content.subjects = hearing(false);
  assert.deepEqual(await minutes(), [without, without]);
  content.subjects = hearing(true);
  const [on, quiet] = await minutes();
  assert.ok(on > without);
  assert.equal(quiet, without, 'the goal leaves listening out');
});
