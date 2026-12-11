import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { KidError } from '../../../domain/KidError.ts';
import { AddGoalCommand } from './AddGoal.ts';
import { RemoveGoalCommand } from './RemoveGoal.ts';
import { UpdateGoalCommand } from './UpdateGoal.ts';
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

test('moving a step: the kid reads why not in German, Ibis the rules in English', async () => {
  const w = goalMediator();
  const { steps } = await w.as('kid').send(AddGoalCommand, { kidId: KID, title: 'T', subject: 'fr', kind: 'topic' });
  await assert.rejects(
    w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: '2026-12-09' }),
    (e) => e instanceof KidError && /An diesem Tag geht das nicht/.test(e.message),
  );
  await assert.rejects(
    w.as('ibis').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: '2026-12-09' }),
    /2026-12-09 is a free day/,
  );
  const before = w.files().plan;
  await assert.rejects(
    w.as('ibis').send(UpdatePlanStepCommand, {
      kidId: KID,
      stepId: steps[0].id,
      date: '2026-12-14',
      status: 'Done' as 'done',
    }),
    /Invalid input for UpdatePlanStep: status/,
  );
  await assert.rejects(
    w.as('ibis').send(UpdatePlanStepCommand, { kidId: KID, stepId: '', status: 'done' }),
    /Invalid input for UpdatePlanStep: stepId/,
  );
  assert.deepEqual(w.files().plan, before, 'a refused change saves nothing');
  const moved = await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, date: '2026-12-14' });
  assert.deepEqual([moved.date, moved.status], ['2026-12-14', 'open']);
  assert.deepEqual(w.told().at(-1), {
    type: 'PlanStepChanged',
    stepId: steps[0].id,
    title: steps[0].title,
    change: 'moved',
    date: '2026-12-14',
  });
  await assert.rejects(
    w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: 's-gone', status: 'done' }),
    /Schritt gibt es nicht mehr/,
  );
});

test('ticking off every step finishes a topic goal; opening one again opens it, but not a dropped goal', async () => {
  const w = goalMediator();
  const { goal, steps } = await w
    .as('kid')
    .send(AddGoalCommand, { kidId: KID, title: 'T', subject: 'fr', kind: 'topic' });
  for (const s of steps) await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: s.id, status: 'done' });
  assert.equal(w.files().goals[0].status, 'done');
  await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, status: 'open' });
  assert.equal(w.files().goals[0].status, 'active');
  await w.as('kid').send(RemoveGoalCommand, { kidId: KID, goalId: goal.id });
  await assert.rejects(
    w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[1].id, status: 'open' }),
    /beendet/,
  );
  await assert.rejects(
    w.as('ibis').send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[1].id, status: 'open' }),
    /is dropped: its steps cannot be opened again/,
  );
});

test("a step opened again takes its goal's topic as it is now", async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-a'), topic('tp-b'));
  const { goal, steps } = await w.as('kid').send(AddGoalCommand, {
    kidId: KID,
    title: 'T',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: ['tp-a', 'tp-b'] },
  });
  const first = steps.find((s) => s.topicId === 'tp-a')!;
  await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: first.id, status: 'done' });
  await w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, scope: { topicIds: ['tp-b'] } });
  const opened = await w.as('kid').send(UpdatePlanStepCommand, { kidId: KID, stepId: first.id, status: 'open' });
  assert.equal(opened.topicId, undefined);
});
