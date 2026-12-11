import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import type { GoalEvent } from '../../../domain/goals/events.ts';
import { AddGoalCommand } from './AddGoal.ts';
import { UpdateGoalCommand } from './UpdateGoal.ts';

const KID = 'kim';

const topic = (id: string, subject = 'fr', extra = {}) => ({
  id,
  subject,
  name: id,
  status: 'active' as const,
  created: TODAY,
  ...extra,
});

test('changing an exam moves the appointment, removes the open steps after the new date and tells Ibis', async () => {
  const w = goalMediator();
  const { goal } = await w
    .as('kid')
    .send(AddGoalCommand, { kidId: KID, title: 'Prüfung', subject: 'fr', kind: 'exam', date: '2026-12-18' });
  const changed = await w.as('kid').send(UpdateGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    title: 'Prüfung 3',
    date: '2026-12-15',
    scope: { topicIds: [], limit: { text: ' Familie ' } },
  });
  assert.deepEqual(
    [changed.title, changed.targetDate, changed.scope],
    ['Prüfung 3', '2026-12-15', { topicIds: [], limit: { text: 'Familie' } }],
  );
  assert.deepEqual([w.files().appointments[0].title, w.files().appointments[0].date], ['Prüfung 3', '2026-12-15']);
  assert.ok(w.files().plan.every((s) => s.date < '2026-12-15'));
  const event = w.told().at(-1)! as GoalEvent & { removedSteps: number };
  assert.equal(event.type, 'GoalChanged');
  assert.ok(event.removedSteps > 0);
  await assert.rejects(
    w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, date: '2026-12-01' }),
    /Zukunft/,
  );
  await assert.rejects(
    w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, subject: 'nope' }),
    /Fach gibt es nicht/,
  );
  await assert.rejects(
    w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: 'g-gone', title: 'x' }),
    /Ziel gibt es nicht mehr/,
  );
  await assert.rejects(
    w.as('ibis').send(UpdateGoalCommand, { kidId: KID, goalId: ' ', title: 'x' }),
    /Invalid input for UpdateGoal: goalId/,
  );
});

test("another subject takes the goal's topics away and its open steps follow", async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'), topic('tp-2'), topic('tp-m', 'ma'));
  const { goal } = await w.as('kid').send(AddGoalCommand, {
    kidId: KID,
    title: 'T',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: ['tp-1', 'tp-2'] },
  });
  assert.ok(w.files().plan.some((s) => s.topicId));
  const moved = await w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, subject: 'ma' });
  assert.deepEqual(moved.scope.topicIds, []);
  assert.ok(w.files().plan.every((s) => s.subject === 'ma' && !s.topicId));
});

test('a scope with only a limit keeps the topics the goal has now', async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'), topic('tp-2'));
  const { goal } = await w
    .as('kid')
    .send(AddGoalCommand, { kidId: KID, title: 'T', subject: 'fr', kind: 'topic', scope: { topicIds: ['tp-1'] } });
  await w.as('ibis').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, scope: { topicIds: ['tp-1', 'tp-2'] } });
  const changed = await w
    .as('kid')
    .send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, scope: { limit: { text: 'nur S. 12' } } });
  assert.deepEqual(changed.scope, { topicIds: ['tp-1', 'tp-2'], limit: { text: 'nur S. 12' } });
});
