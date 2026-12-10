// GoalBook.test.ts – The rules of goals and plan steps together, and the events they raise.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { GoalEvent } from './events.ts';
import { GoalBook } from './GoalBook.ts';
import type { GoalProps, PlanStepProps } from './types.ts';

const TODAY = '2026-12-07';

const goal = (over: Partial<GoalProps> = {}): GoalProps => ({
  id: 'g1',
  title: 'Prüfung',
  subject: 'fr',
  kind: 'exam',
  targetDate: '2026-12-17',
  appointmentId: 'a1',
  topics: [],
  status: 'active',
  created: TODAY,
  ...over,
});

const step = (over: Partial<PlanStepProps> = {}): PlanStepProps => ({
  id: 's1',
  goalId: 'g1',
  subject: 'fr',
  date: '2026-12-10',
  minutes: 15,
  kind: 'practice',
  title: 'Üben',
  focus: [],
  status: 'open',
  ...over,
});

const book = (files: {
  goals?: GoalProps[];
  plan?: PlanStepProps[];
  appointments?: { id: string; type: 'exam' | 'homework'; subject: string; title: string; date: string }[];
}) =>
  GoalBook.restore('kim', { goals: files.goals ?? [], plan: files.plan ?? [], appointments: files.appointments ?? [] });

test('a step says what happened to it', () => {
  const b = book({
    goals: [goal()],
    plan: [step(), step({ id: 's2' }), step({ id: 's3' }), step({ id: 's4', status: 'done', doneAt: 'x' })],
  });
  b.step('s1')!.update({ status: 'done' }, '2026-12-07T10:00:00.000Z');
  b.step('s2')!.update({ date: '2026-12-11' }, 'now');
  b.step('s3')!.update({ status: 'skipped' }, 'now');
  b.step('s4')!.update({ status: 'open' }, 'now');
  assert.equal(b.step('s1')!.state.doneAt, '2026-12-07T10:00:00.000Z');
  assert.equal(b.step('s4')!.state.doneAt, undefined);
  assert.deepEqual(
    b.takeEvents().map((e) => [(e as GoalEvent & { change: string }).change, (e as { date?: string }).date]),
    [
      ['ticked off', undefined],
      ['moved', '2026-12-11'],
      ['skipped', undefined],
      ['changed', undefined],
    ],
  );
  assert.deepEqual(b.takeEvents(), []);
});

test('changing a goal moves its appointment, aligns its open steps and removes the ones on or after the new date', () => {
  const b = book({
    goals: [goal({ topicIds: ['tp-1', 'tp-2'] })],
    plan: [
      step({ topicId: 'tp-1' }),
      step({ id: 's2', date: '2026-12-14', topicId: 'tp-2' }),
      step({ id: 's3', date: '2026-12-15', status: 'done' }),
    ],
    appointments: [{ id: 'a1', type: 'exam', subject: 'fr', title: 'Prüfung', date: '2026-12-17' }],
  });
  const g = b.goal('g1')!;
  b.changeGoal(g, { title: 'Test', subject: 'ma', topicIds: ['tp-2'], date: '2026-12-14' }, [], (goalNow, id) =>
    (goalNow.topicIds ?? []).includes(id!) ? id : undefined,
  );
  assert.deepEqual(b.appointment('a1'), { id: 'a1', type: 'exam', subject: 'ma', title: 'Test', date: '2026-12-14' });
  assert.deepEqual(
    b.steps.map((s) => [s.id, s.state.subject, s.topicId]),
    [
      ['s1', 'ma', undefined],
      ['s3', 'fr', undefined],
    ],
    'the done step stays as it was',
  );
  const [event] = b.takeEvents() as GoalEvent[];
  assert.deepEqual(event, {
    type: 'GoalChanged',
    goalId: 'g1',
    before: { title: 'Prüfung', date: '2026-12-17', topicIds: ['tp-1', 'tp-2'] },
    after: { title: 'Test', date: '2026-12-14', topicIds: ['tp-2'] },
    newTopics: [],
    removedSteps: 1,
  });
});

test('removing a goal drops it once, with its open steps and its exam', () => {
  const b = book({
    goals: [goal()],
    plan: [step(), step({ id: 's2', status: 'done' })],
    appointments: [{ id: 'a1', type: 'exam', subject: 'fr', title: 'Prüfung', date: '2026-12-17' }],
  });
  b.removeGoal('g1');
  b.removeGoal('g1');
  b.removeGoal('nope');
  assert.equal(b.goal('g1')!.status, 'dropped');
  assert.deepEqual(
    b.steps.map((s) => s.id),
    ['s2'],
  );
  assert.deepEqual(b.appointments, []);
  assert.deepEqual(
    b.takeEvents().map((e) => e.type),
    ['GoalRemoved'],
  );
});

test('removing an exam goal keeps its appointment while another goal still uses it', () => {
  const b = book({
    goals: [goal(), goal({ id: 'g2' })],
    appointments: [{ id: 'a1', type: 'exam', subject: 'fr', title: 'Prüfung', date: '2026-12-17' }],
  });
  b.removeGoal('g1');
  assert.deepEqual(
    b.appointments.map((a) => a.id),
    ['a1'],
  );
  b.removeGoal('g2');
  assert.deepEqual(b.appointments, []);
});

test('a new plan replaces the open steps from today on and keeps the rest, sorted by date', () => {
  const b = book({
    goals: [goal()],
    plan: [
      step({ date: '2026-12-12' }),
      step({ id: 'old', date: '2026-12-01' }),
      step({ id: 'done', date: '2026-12-09', status: 'done' }),
      step({ id: 'other', goalId: 'g2', date: '2026-12-08' }),
    ],
  });
  b.replacePlan('g1', [step({ id: 'new', date: '2026-12-11' })], TODAY);
  assert.deepEqual(
    b.steps.map((s) => s.id),
    ['old', 'other', 'done', 'new'],
  );
});

test('a topic goal whose steps are all done is finished; an exam is not', () => {
  const b = book({
    goals: [goal({ kind: 'topic' }), goal({ id: 'g2' })],
    plan: [step({ status: 'done' }), step({ id: 's2', goalId: 'g2', status: 'done' })],
  });
  b.finishIfDone('g1');
  b.finishIfDone('g2');
  assert.deepEqual(
    b.goals.map((g) => g.status),
    ['done', 'active'],
  );
});

test("deleting an appointment drops its goals and their open steps, or the homework's step", () => {
  const b = book({
    goals: [goal()],
    plan: [step(), step({ id: 'hw-a2', goalId: undefined, kind: 'homework' }), step({ id: 's3', status: 'done' })],
    appointments: [
      { id: 'a1', type: 'exam', subject: 'fr', title: 'Prüfung', date: '2026-12-17' },
      { id: 'a2', type: 'homework', subject: 'fr', title: 'S. 31', date: '2026-12-11' },
    ],
  });
  b.deleteAppointment('a1');
  b.deleteAppointment('a2');
  b.deleteAppointment('a2');
  assert.equal(b.goal('g1')!.status, 'dropped');
  assert.deepEqual(
    b.steps.map((s) => s.id),
    ['s3'],
  );
  assert.deepEqual(
    b.takeEvents().map((e) => (e as GoalEvent & { kind: string }).kind),
    ['exam', 'homework'],
  );
});
