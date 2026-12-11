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

test('fallbackSteps plans an exam like the old rule, and the result is valid', () => {
  const steps = fallbackSteps({ ...base, goal: exam('2026-12-10'), otherSteps: [] });
  assert.deepEqual(
    steps.map((s) => s.kind).sort(),
    ['practice', 'practice', 'practice', 'practiceTest', 'review'].sort(),
  );
  for (const s of steps) assert.ok(![3, 6].includes(toDate(s.date).getDay()), s.date + ' is free');
  assert.ok(steps.every((s) => s.goalId === 'g-1' && s.status === 'open' && s.subject === 'fr'));
  assert.deepEqual(validatePlan({ ...base, steps, otherSteps: [], deadline: '2026-12-10' }), []);
});

test('fallbackSteps: an exam tomorrow gets only a short review, a topic gets 4 practice steps', () => {
  assert.deepEqual(
    fallbackSteps({ ...base, goal: exam('2026-12-01'), otherSteps: [] }).map((s) => s.kind),
    ['review'],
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
  const steps = fallbackSteps({ ...base, maxMinutes: 10, goal: exam('2026-12-10'), otherSteps: [] });
  assert.equal(steps.length, 5);
  assert.ok(steps.every((s) => s.minutes <= 10));
  assert.deepEqual(validatePlan({ ...base, maxMinutes: 10, steps, otherSteps: [], deadline: '2026-12-10' }), []);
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
