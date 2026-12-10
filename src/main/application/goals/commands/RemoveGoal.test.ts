import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator } from '../../../../../test/fakes/goals.ts';
import { AddGoalCommand } from './AddGoal.ts';
import { RemoveGoalCommand } from './RemoveGoal.ts';

const KID = 'kim';

test('removing a goal twice is fine, and only the first time is news', async () => {
  const w = goalMediator();
  const { goal } = await w
    .as('kid')
    .send(AddGoalCommand, { kidId: KID, title: 'P', subject: 'fr', kind: 'exam', date: '2026-12-17' });
  await w.as('kid').send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  await w.as('kid').send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  assert.deepEqual(
    [w.files().goals[0].status, w.files().plan.length, w.files().appointments.length],
    ['dropped', 0, 0],
  );
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['GoalAdded', 'GoalRemoved'],
  );
});

test('removing a goal needs its id', async () => {
  const w = goalMediator();
  await assert.rejects(
    w.as('ibis').send(RemoveGoalCommand, { kidId: KID } as { kidId: string; goalId: string }),
    /Invalid input for RemoveGoal: goalId/,
  );
  assert.deepEqual(w.told(), []);
});
