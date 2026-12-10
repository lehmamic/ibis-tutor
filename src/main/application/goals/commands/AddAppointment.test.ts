// AddAppointment.test.ts – Homework entered by hand through the mediator.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator } from '../../../../../test/fakes/goals.ts';
import { AddAppointmentCommand } from './AddAppointment.ts';
import { DeleteAppointmentCommand } from './DeleteAppointment.ts';

const KID = 'kim';

test('homework entered by hand gets a step the day before; deleting it removes both and tells Ibis', async () => {
  const w = goalMediator();
  await assert.rejects(
    w
      .as('kid')
      .send(AddAppointmentCommand, { kidId: KID, type: 'homework', subject: 'fr', title: 'S. 31', date: 'morgen' }),
    /Datum gibt es nicht/,
  );
  const a = await w.as('kid').send(AddAppointmentCommand, {
    kidId: KID,
    type: 'homework',
    subject: 'fr',
    title: '',
    date: '2026-12-11',
    minutes: 200,
  });
  assert.deepEqual([a.title, a.minutes], ['Hausaufgabe', 60]);
  assert.deepEqual(
    w.files().plan.map((s) => [s.id, s.date]),
    [['hw-' + a.id, '2026-12-10']],
  );
  await w.as('kid').send(DeleteAppointmentCommand, { kidId: KID, appointmentId: a.id });
  assert.deepEqual([w.files().plan.length, w.files().appointments.length], [0, 0]);
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['HomeworkAdded', 'AppointmentDeleted'],
  );
});
