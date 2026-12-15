import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { GoalEvent } from '../../../domain/goals/events.ts';
import { DEFAULT_STEP_MINUTES } from '../../../domain/goals/stepMinutes.ts';
import { KidError } from '../../../domain/KidError.ts';
import { AddGoalCommand } from './AddGoal.ts';
import { RemoveGoalCommand } from './RemoveGoal.ts';
import { UpdatePlanStepCommand } from './UpdatePlanStep.ts';

const KID = 'kim';

const topic = (id: string, subject = 'fr', extra = {}) => ({
  id,
  subject,
  name: id,
  status: 'active' as const,
  created: TODAY,
  ...extra,
});

test('a goal needs a title, a subject and a known kind; nothing else is saved', async () => {
  const w = goalMediator();
  const goal = { kidId: KID, title: 'Wörter', subject: 'fr', kind: 'topic' } as const;
  await assert.rejects(
    w.as('ibis').send(AddGoalCommand, { ...goal, kind: 'Exam' as 'exam' }),
    /Invalid input for AddGoal: kind/,
  );
  await assert.rejects(w.as('ibis').send(AddGoalCommand, { ...goal, title: '  ' }), /Invalid input for AddGoal: title/);
  await assert.rejects(
    w.as('ibis').send(AddGoalCommand, { ...goal, subject: undefined as unknown as string }),
    /Invalid input for AddGoal: subject/,
  );
  assert.deepEqual([w.files().goals, w.told()], [[], []]);
});

test('an exam needs a date in the future; it gets an appointment, a first plan and one event for the kid', async () => {
  const w = goalMediator();
  await assert.rejects(
    w.as('kid').send(AddGoalCommand, { kidId: KID, title: 'X', subject: 'fr', kind: 'exam' }),
    /Datum in der Zukunft/,
  );
  await assert.rejects(
    w.as('kid').send(AddGoalCommand, { kidId: KID, title: 'X', subject: 'de', kind: 'topic' }),
    /Fach gibt es nicht/,
  );
  const { goal, steps } = await w
    .as('kid')
    .send(AddGoalCommand, { kidId: KID, title: 'Prüfung Unité 2', subject: 'fr', kind: 'exam', date: '2026-12-17' });
  assert.equal(w.files().appointments[0].id, goal.appointmentId);
  assert.ok(steps.length >= 3);
  assert.deepEqual(
    w.files().plan.map((s) => s.id),
    steps.map((s) => s.id),
  );
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['GoalAdded'],
  );
  const second = await w
    .as('ibis')
    .send(AddGoalCommand, { kidId: KID, title: 'Wörter', subject: 'fr', kind: 'exam', date: '2026-12-17' });
  assert.equal(second.goal.appointmentId, goal.appointmentId);
  assert.equal(w.files().appointments.length, 1);
  assert.equal(w.told().length, 1);
});

test("only the kid makes new topics from typed names; a topic of another subject is refused in each one's language", async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'), topic('tp-m', 'ma'));
  await assert.rejects(
    w
      .as('kid')
      .send(AddGoalCommand, { kidId: KID, title: 'X', subject: 'fr', kind: 'topic', scope: { topicIds: ['tp-m'] } }),
    (e) => e instanceof KidError && /gibt es nicht mehr/.test(e.message),
  );
  await assert.rejects(
    w
      .as('ibis')
      .send(AddGoalCommand, { kidId: KID, title: 'X', subject: 'fr', kind: 'topic', scope: { topicIds: ['tp-m'] } }),
    (e) => !(e instanceof KidError) && /Unknown topic tp-m for subject fr/.test((e as Error).message),
  );
  await assert.rejects(
    w.as('kid').send(AddGoalCommand, { kidId: KID, title: 'X', subject: 'fr', kind: 'exam', newTopics: ['Neu'] }),
    /Datum/,
  );
  assert.equal(w.topics.made, 0);
  const { goal } = await w.as('kid').send(AddGoalCommand, {
    kidId: KID,
    title: 'T',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: ['tp-1'] },
    newTopics: ['Neu', 'neu', ' '],
  });
  assert.deepEqual(goal.scope.topicIds, ['tp-1', 'tp-new-1']);
  assert.deepEqual((w.told()[0] as GoalEvent & { newTopics: unknown }).newTopics, [{ id: 'tp-new-1', name: 'Neu' }]);
  const byIbis = await w
    .as('ibis')
    .send(AddGoalCommand, { kidId: KID, title: 'Y', subject: 'fr', kind: 'topic', newTopics: ['Erfunden'] });
  assert.deepEqual(byIbis.goal.scope.topicIds, []);
  assert.equal(w.topics.made, 1);
});

test('a command writes only the files it changed', async () => {
  const w = goalMediator();
  const { steps } = await w.as('kid').send(AddGoalCommand, { kidId: KID, title: 'T', subject: 'fr', kind: 'topic' });
  assert.deepEqual(w.goals.writes.splice(0), ['goals', 'plan']);
  await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, medium: 'paper' });
  assert.deepEqual(w.goals.writes.splice(0), ['plan']);
  await w.as('kid').send(RemoveGoalCommand, { kidId: KID, goalId: 'g-gone' });
  assert.deepEqual(w.goals.writes, []);
});

test('a new exam over a topic the kid just named sizes its final pass by that topic, not by the whole subject', async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'));
  w.content.words.push(
    ...Array.from({ length: 30 }, (_, i) => ({
      id: `w-${i}`,
      subject: 'fr',
      question: `q${i}`,
      answer: `a${i}`,
      topicId: 'tp-1',
    })),
  );
  const { goal, steps } = await w.as('kid').send(AddGoalCommand, {
    kidId: KID,
    title: 'Neu',
    subject: 'fr',
    kind: 'exam',
    date: addDays(TODAY, 10),
    newTopics: ['Neu'],
  });
  assert.deepEqual(goal.scope.topicIds, ['tp-new-1']);
  const finalPass = steps.filter((s) => s.kind === 'finalPass');
  assert.deepEqual(
    finalPass.map((s) => s.minutes),
    [DEFAULT_STEP_MINUTES],
    'the new topic has no items yet',
  );
});
