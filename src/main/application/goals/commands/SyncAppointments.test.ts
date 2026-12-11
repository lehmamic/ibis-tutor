import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import { SyncAppointmentsCommand } from './SyncAppointments.ts';

const KID = 'kim';

const examIn = (id: string, days: number) => ({
  id,
  type: 'exam' as const,
  subject: 'fr',
  title: 'Prüfung',
  date: addDays(TODAY, days),
});

test('a future exam gets a goal and a first plan, once', async () => {
  const w = goalMediator();
  w.goals.seed(KID, { goals: [], plan: [], appointments: [examIn('a-1', 9)] });
  assert.equal(await w.as('app').send(SyncAppointmentsCommand, { kidId: KID }), 1);
  const goal = w.files().goals.find((g) => g.appointmentId === 'a-1')!;
  assert.deepEqual([goal.kind, goal.status, goal.targetDate], ['exam', 'active', addDays(TODAY, 9)]);
  assert.ok(w.files().plan.some((s) => s.goalId === goal.id));
  assert.ok(w.told().some((e) => e.type === 'ExamPlannedByRule'));
  assert.equal(await w.as('app').send(SyncAppointmentsCommand, { kidId: KID }), 0);
  assert.equal(w.files().goals.length, 1);
});

test('a future homework gets its step the day before, once', async () => {
  const w = goalMediator();
  const homework = { id: 'a-2', type: 'homework' as const, subject: 'fr', title: 'Heft', date: addDays(TODAY, 3) };
  w.goals.seed(KID, { goals: [], plan: [], appointments: [homework] });
  assert.equal(await w.as('app').send(SyncAppointmentsCommand, { kidId: KID }), 1);
  const step = w.files().plan.find((s) => s.id === 'hw-a-2')!;
  assert.deepEqual([step.kind, step.date], ['homework', addDays(TODAY, 2)]);
  assert.equal(await w.as('app').send(SyncAppointmentsCommand, { kidId: KID }), 0);
});

test('an exam goal whose date has passed is closed, past appointments plan nothing', async () => {
  const w = goalMediator();
  const past = examIn('a-3', -2);
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-old',
        title: 'Prüfung',
        subject: 'fr',
        kind: 'exam',
        appointmentId: 'a-3',
        targetDate: past.date,
        scope: { topicIds: [] },
        status: 'active',
        created: `${TODAY}T08:00:00.000Z`,
      },
    ],
    plan: [],
    appointments: [past, examIn('a-4', -1)],
  });
  assert.equal(await w.as('app').send(SyncAppointmentsCommand, { kidId: KID }), 0);
  assert.equal(w.files().goals.length, 1);
  assert.equal(w.files().goals[0].status, 'done');
});
