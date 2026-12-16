import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { newLesson } from '../../../../../test/fakes/lessons.ts';
import type { StepKind } from '../../../domain/goals/types.ts';
import { AddGoalCommand } from './AddGoal.ts';
import { PlanGoalCommand } from './PlanGoal.ts';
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

test("Ibis' plan follows the rules and the goal's topics, and keeps done steps", async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'), topic('tp-2'));
  const { goal, steps } = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'P',
    subject: 'fr',
    kind: 'exam',
    date: '2026-12-17',
    scope: { topicIds: ['tp-1'] },
  });
  await w
    .as('app')
    .send(UpdatePlanStepCommand, { kidId: KID, stepId: steps[0].id, status: 'done', result: { right: 4, total: 5 } });
  const plan = (
    s: { date: string; minutes: number; kind: StepKind; title: string; focus?: string[]; topicId?: string }[],
  ) => w.as('ibis').send(PlanGoalCommand, { kidId: KID, goalId: goal.id, steps: s });
  await assert.rejects(plan([{ date: '2026-12-09', minutes: 15, kind: 'practice', title: 'Üben' }]), /free day/);
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 15, kind: 'practice', title: 'Üben', topicId: 'tp-2' }]),
    /topicIds are \[tp-1\]/,
  );
  await assert.rejects(
    plan([{ date: '2026-12-17', minutes: 15, kind: 'practice', title: 'Üben' }]),
    /not before the exam/,
  );
  const before = w.files().plan;
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 20, kind: 'worksheets' as StepKind, title: 'Üben' }]),
    /Invalid input for PlanGoal: steps\.0\.kind/,
  );
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 20, kind: 'practice', title: ' ' }]),
    /Invalid input for PlanGoal: steps\.0\.title/,
  );
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 90, kind: 'practice', title: 'Üben' }]),
    /Invalid input for PlanGoal: steps\.0\.minutes/,
  );
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 20, kind: 'practice', title: 'Üben', focus: 'a, b' as unknown as string[] }]),
    /Invalid input for PlanGoal: steps\.0\.focus/,
  );
  await assert.rejects(
    plan([{ date: '2026-12-10', minutes: 20, kind: 'practice', title: 'Üben' }]),
    /needs a final pass \(kind finalPass\) over the whole scope on 2026-12-15/,
  );
  assert.deepEqual(w.files().plan, before, 'a refused plan saves nothing');
  const finalPass = { date: '2026-12-15', minutes: 15, kind: 'finalPass' as const, title: 'Schlussdurchgang' };
  const fresh = await plan([
    { date: '2026-12-10', minutes: 20, kind: 'flashcards', title: 'Wörter', focus: ['Familie'], topicId: 'tp-1' },
    finalPass,
  ]);
  assert.deepEqual([fresh[0].kind, fresh[0].title, fresh[0].topicId], ['flashcards', 'Wörter', 'tp-1']);
  const blanks = await plan([
    { date: '2026-12-10', minutes: 20, kind: 'practice', title: 'Üben', focus: ['', ' ', 'a', 'b', 'c', 'd', 'e'] },
    finalPass,
  ]);
  assert.deepEqual(blanks[0].focus, ['a', 'b', 'c', 'd', 'e'], 'blanks are dropped before the count');
  const mine = w.files().plan.filter((s) => s.goalId === goal.id);
  assert.equal(mine.length, 3);
  assert.ok(mine.some((s) => s.status === 'done' && s.result?.right === 4 && s.doneAt));
});

test('a final pass already done stays enough, and a project gets no final pass', async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'));
  const { goal } = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'P',
    subject: 'fr',
    kind: 'exam',
    date: '2026-12-17',
    scope: { topicIds: ['tp-1'] },
  });
  const [pass] = await w.as('ibis').send(PlanGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    steps: [{ date: '2026-12-15', minutes: 15, kind: 'finalPass', title: 'Schlussdurchgang' }],
  });
  await assert.rejects(
    w.as('ibis').send(PlanGoalCommand, { kidId: KID, goalId: goal.id, steps: [] }),
    /needs a final pass/,
    'an open final pass is replaced by the new plan',
  );
  await w.as('app').send(UpdatePlanStepCommand, { kidId: KID, stepId: pass.id, status: 'done' });
  assert.deepEqual(await w.as('ibis').send(PlanGoalCommand, { kidId: KID, goalId: goal.id, steps: [] }), []);

  const project = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'Dezimalzahlen',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: ['tp-1'] },
  });
  const step = { date: '2026-12-10', minutes: 15, title: 'Üben' };
  await assert.rejects(
    w.as('ibis').send(PlanGoalCommand, {
      kidId: KID,
      goalId: project.goal.id,
      steps: [{ ...step, kind: 'finalPass' }],
    }),
    /only for exams/,
  );
  const plan = await w.as('ibis').send(PlanGoalCommand, {
    kidId: KID,
    goalId: project.goal.id,
    steps: [{ ...step, kind: 'practice' }],
  });
  assert.equal(plan.length, 1);
});

test('a lesson step keeps only a ready lesson of its own topic', async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-1'), topic('tp-2'));
  const ready = (id: string, topicId: string, status: 'ready' | 'withdrawn' = 'ready') => ({
    ...newLesson(id, { topicId }),
    status,
    progress: { solved: [] },
  });
  w.lessons.push(ready('l-1', 'tp-1'), ready('l-2', 'tp-2'), ready('l-3', 'tp-1', 'withdrawn'));
  const { goal } = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'P',
    subject: 'fr',
    kind: 'topic',
    scope: { topicIds: ['tp-1'] },
  });
  const step = (lessonId: string, date: string) => ({
    date,
    minutes: 15,
    kind: 'lesson' as StepKind,
    title: 'Lektion',
    topicId: 'tp-1',
    lessonId,
  });
  const planned = await w.as('ibis').send(PlanGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    steps: [step('l-1', '2026-12-10'), step('l-2', '2026-12-11'), step('l-3', '2026-12-14'), step('l-9', '2026-12-15')],
  });
  assert.deepEqual(
    planned.map((s) => s.lessonId),
    ['l-1', undefined, undefined, undefined],
  );
});
