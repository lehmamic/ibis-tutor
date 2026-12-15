import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, toDate } from '../../../shared/contracts/dates.ts';
import type { Goal, PlanStep } from '../../../shared/views/goals.ts';
import { daySummary } from '../../domain/goals/daySummary.ts';
import { fallbackSteps, homeworkStep, validatePlan } from './planRules.ts';

const base = { today: '2026-11-30', maxMinutes: 40, freeDays: [3, 6] };

const step = (date: string, minutes = 15, over: Partial<PlanStep> = {}): PlanStep => ({
  id: 's-' + date + minutes,
  subject: 'fr',
  date,
  minutes,
  kind: 'practice',
  title: 'Üben',
  focus: [],
  status: 'open',
  ...over,
});

const exam = (date: string): Goal => ({
  id: 'g-1',
  title: 'Französisch-Prüfung',
  subject: 'fr',
  kind: 'exam',
  targetDate: date,
  scope: { topicIds: [] },
  status: 'active',
  created: '2026-11-30',
});

test('validatePlan names every broken rule', () => {
  assert.deepEqual(
    validatePlan({ ...base, steps: [step('2026-12-01'), step('2026-12-04')], otherSteps: [], deadline: '2026-12-10' }),
    [],
  );
  assert.match(validatePlan({ ...base, steps: [step('2026-11-29')], otherSteps: [] }).join(), /past/);
  assert.match(validatePlan({ ...base, steps: [step('2026-12-02')], otherSteps: [] }).join(), /free day/);
  assert.match(
    validatePlan({ ...base, steps: [step('2026-12-10')], otherSteps: [], deadline: '2026-12-10' }).join(),
    /before the exam/,
  );
  assert.match(
    validatePlan({
      ...base,
      steps: [step('2026-12-01', 30)],
      otherSteps: [step('2026-12-01', 15, { id: 'other', subject: 'ma' })],
    }).join(),
    /more than 40 minutes/,
  );
  assert.deepEqual(
    validatePlan({
      ...base,
      steps: [step('2026-12-01', 30)],
      otherSteps: [step('2026-12-01', 15, { id: 'other', status: 'done' })],
    }),
    [],
  );
  assert.match(validatePlan({ ...base, steps: [step('2026-12-01', 2)], otherSteps: [] }).join(), /minutes/);
  const many = Array.from({ length: 31 }, (_, i) =>
    step('2027-01-' + String((i % 28) + 1).padStart(2, '0'), 5, { id: 'm' + i }),
  );
  assert.match(
    validatePlan({ ...base, maxMinutes: 120, freeDays: [], steps: many, otherSteps: [] }).join(),
    /at most 30 steps/,
  );
});

const examCheck = (deadline: string) => ({ deadline, kind: 'exam' as const });
const plan = (steps: PlanStep[]) => steps.map((s) => [s.date, s.kind, s.minutes]);

test('fallbackSteps plans an exam with practice, a practice test and a final pass, and the result is valid', () => {
  const steps = fallbackSteps({ ...base, goal: exam('2026-12-12'), otherSteps: [] });
  assert.deepEqual(plan(steps), [
    ['2026-12-04', 'practice', 15],
    ['2026-12-07', 'practice', 15],
    ['2026-12-08', 'practiceTest', 20],
    ['2026-12-10', 'finalPass', 15],
    ['2026-12-11', 'review', 10],
  ]);
  for (const s of steps) assert.ok(![3, 6].includes(toDate(s.date).getDay()), s.date + ' is free');
  assert.ok(steps.every((s) => s.goalId === 'g-1' && s.status === 'open' && s.subject === 'fr'));
  assert.deepEqual(new Set(steps.map((s) => s.id)).size, steps.length);
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: [], ...examCheck('2026-12-12') }), []);
});

test('fallbackSteps: a free day before the exam moves the final pass to the day before, without a review', () => {
  const steps = fallbackSteps({ ...base, goal: exam('2026-12-10'), otherSteps: [] });
  assert.deepEqual(
    steps.filter((s) => s.date >= '2026-12-07').map((s) => [s.date, s.kind]),
    [['2026-12-08', 'finalPass']],
  );
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: [], ...examCheck('2026-12-10') }), []);
});

test('fallbackSteps splits a long final pass over the days before, sized by the scope', () => {
  const needs = { finalPassMinutes: 70, topicOrder: [] };
  const steps = fallbackSteps({ ...base, goal: exam('2026-12-12'), otherSteps: [], needs });
  const passes = steps.filter((s) => s.kind === 'finalPass');
  assert.deepEqual(plan(passes), [
    ['2026-12-08', 'finalPass', 30],
    ['2026-12-10', 'finalPass', 40],
  ]);
  assert.ok(steps.some((s) => s.date === '2026-12-11' && s.kind === 'review'));
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: [], ...examCheck('2026-12-12') }), []);
});

test('fallbackSteps puts the topics with the biggest gaps first', () => {
  const goal = { ...exam('2026-12-12'), scope: { topicIds: ['tp-a', 'tp-b'] } };
  const steps = fallbackSteps({
    ...base,
    goal,
    otherSteps: [],
    needs: { finalPassMinutes: 0, topicOrder: ['tp-b', 'tp-a'] },
  });
  assert.deepEqual(
    steps.filter((s) => s.kind === 'practice').map((s) => s.topicId),
    ['tp-b', 'tp-a'],
  );
  assert.equal(steps.find((s) => s.kind === 'finalPass')?.topicId, undefined, 'the final pass covers every topic');
});

test('validatePlan: an exam needs a final pass, a project may not have one', () => {
  const pass = step('2026-12-08', 15, { kind: 'finalPass' });
  assert.match(
    validatePlan({ ...base, steps: [step('2026-12-01')], otherSteps: [], ...examCheck('2026-12-10') }).join(),
    /final pass/,
  );
  assert.deepEqual(validatePlan({ ...base, steps: [pass], otherSteps: [], ...examCheck('2026-12-10') }), []);
  assert.match(validatePlan({ ...base, steps: [pass], otherSteps: [], kind: 'topic' }).join(), /only for exams/);
  assert.deepEqual(validatePlan({ ...base, steps: [step('2026-12-01')], otherSteps: [], kind: 'topic' }), []);
  assert.deepEqual(
    validatePlan({
      ...base,
      steps: [],
      otherSteps: [],
      ...examCheck('2026-12-10'),
      keptSteps: [{ ...pass, status: 'done' }],
    }),
    [],
  );
});

test('fallbackSteps: an exam tomorrow gets the final pass today, a topic gets 4 practice steps', () => {
  assert.deepEqual(
    fallbackSteps({ ...base, goal: exam('2026-12-01'), otherSteps: [] }).map((s) => [s.date, s.kind]),
    [['2026-11-30', 'finalPass']],
  );
  const topic: Goal = { ...exam(''), kind: 'topic', targetDate: undefined, title: 'Dezimalzahlen' };
  const steps = fallbackSteps({ ...base, goal: topic, otherSteps: [] });
  assert.equal(steps.length, 4);
  assert.ok(steps.every((s) => s.kind === 'practice'));
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: [] }), []);
});

test('homework is done the day before, and daySummary adds up the minutes', () => {
  const hw = homeworkStep({
    id: 'a1',
    type: 'homework',
    subject: 'ma',
    title: 'S. 31',
    date: '2026-12-04',
    minutes: 20,
  });
  assert.equal(hw.date, '2026-12-03');
  assert.equal(hw.kind, 'homework');
  assert.equal(hw.goalId, undefined);
  const week = Array.from({ length: 7 }, (_, i) => addDays('2026-12-01', i));
  const days = daySummary([hw, step('2026-12-03', 10)], week);
  assert.equal(days.length, 7);
  assert.equal(days.find((d) => d.date === '2026-12-03')?.minutes, 30);
});

test('fallbackSteps shrinks steps to a small daily limit instead of planning nothing', () => {
  const steps = fallbackSteps({ ...base, maxMinutes: 10, goal: exam('2026-12-12'), otherSteps: [] });
  assert.ok(steps.length >= 5);
  assert.ok(steps.every((s) => s.minutes <= 10));
  assert.deepEqual(validatePlan({ ...base, maxMinutes: 10, steps, otherSteps: [], ...examCheck('2026-12-12') }), []);
});

test('time per day: a day without time is like a free day, a short day has a lower limit', () => {
  const dayLimits = { '2026-12-01': 0, '2026-12-03': 10 };
  assert.match(validatePlan({ ...base, dayLimits, steps: [step('2026-12-01')], otherSteps: [] }).join(), /no time/);
  assert.match(
    validatePlan({ ...base, dayLimits, steps: [step('2026-12-03', 15)], otherSteps: [] }).join(),
    /more than 10 minutes/,
  );
  assert.deepEqual(validatePlan({ ...base, dayLimits, steps: [step('2026-12-03', 10)], otherSteps: [] }), []);
  assert.match(
    validatePlan({ ...base, dayLimits: { '2026-12-04': 90 }, steps: [step('2026-12-04', 45)], otherSteps: [] }).join(),
    /more than 40 minutes/,
  );
  const steps = fallbackSteps({ ...base, dayLimits, goal: exam('2026-12-10'), otherSteps: [] });
  assert.ok(steps.every((s) => s.date !== '2026-12-01'));
  assert.ok(steps.filter((s) => s.date === '2026-12-03').every((s) => s.minutes <= 10));
});

test('fallbackSteps take short focus words from the limit text, never the whole text', () => {
  const text = 'Voci S. 72; Verben, ' + 'x'.repeat(90) + '; a; b; c; d';
  const goal = { ...exam('2026-12-10'), scope: { topicIds: [], limit: { text } } };
  const [first] = fallbackSteps({ ...base, goal, otherSteps: [] });
  assert.deepEqual(first.focus, ['Voci S. 72', 'Verben', 'x'.repeat(60), 'a', 'b']);
});

test('validatePlan: a done final pass two days before still counts when the plan is changed the day before', () => {
  const kept = step('2026-12-10', 15, { kind: 'finalPass', status: 'done' });
  const review = step('2026-12-11', 10, { kind: 'review' });
  const today = { ...base, today: '2026-12-11' };
  assert.deepEqual(
    validatePlan({ ...today, steps: [review], otherSteps: [], ...examCheck('2026-12-12'), keptSteps: [kept] }),
    [],
  );
  assert.match(
    validatePlan({ ...today, steps: [], otherSteps: [], ...examCheck('2026-12-12'), keptSteps: [kept] }).join(),
    /add a review step on 2026-12-11/,
  );
});

test('fallbackSteps and validatePlan agree when other goals fill the days before the exam', () => {
  const other = (date: string) => step(date, 20, { goalId: 'g-2' });
  const otherSteps = [other('2026-12-10'), other('2026-12-11')];
  const rules = { ...base, maxMinutes: 20 };
  const steps = fallbackSteps({ ...rules, goal: exam('2026-12-12'), otherSteps });
  assert.deepEqual(
    steps.filter((s) => s.kind === 'finalPass').map((s) => s.date),
    ['2026-12-08'],
  );
  assert.deepEqual(validatePlan({ ...rules, steps, otherSteps, ...examCheck('2026-12-12') }), []);
});

test('fallbackSteps puts no practice or practice test after the first part of the final pass', () => {
  const full: PlanStep[] = [];
  for (let d = base.today; d < '2026-12-08'; d = addDays(d, 1)) full.push(step(d, 40, { goalId: 'g-2' }));
  const needs = { finalPassMinutes: 70, topicOrder: [] };
  const steps = fallbackSteps({ ...base, goal: exam('2026-12-12'), otherSteps: full, needs });
  const first = steps.find((s) => s.kind === 'finalPass')!.date;
  const late = steps.filter((s) => s.kind !== 'finalPass' && s.kind !== 'review' && s.date >= first);
  assert.deepEqual(plan(late), []);
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: full, ...examCheck('2026-12-12') }), []);
});
