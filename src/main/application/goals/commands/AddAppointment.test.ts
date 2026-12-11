import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator } from '../../../../../test/fakes/goals.ts';
import { EXAM_NEEDS_DATE } from '../../../domain/goals/Goal.ts';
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
  const short = await w.as('kid').send(AddAppointmentCommand, {
    kidId: KID,
    type: 'homework',
    subject: 'fr',
    title: 'S. 32',
    date: '2026-12-12',
  });
  assert.equal(short.minutes, 15, 'a missing length gets the default');
  await w.as('kid').send(DeleteAppointmentCommand, { kidId: KID, appointmentId: short.id });
  assert.deepEqual(
    w.files().plan.map((s) => [s.id, s.date]),
    [['hw-' + a.id, '2026-12-10']],
  );
  await w.as('kid').send(DeleteAppointmentCommand, { kidId: KID, appointmentId: a.id });
  assert.deepEqual([w.files().plan.length, w.files().appointments.length], [0, 0]);
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['HomeworkAdded', 'HomeworkAdded', 'AppointmentDeleted', 'AppointmentDeleted'],
  );
});

test('an exam with a date that does not exist is refused with a message for the kid', async () => {
  const w = goalMediator();
  await assert.rejects(
    w.as('kid').send(AddAppointmentCommand, { kidId: KID, type: 'exam', subject: 'fr', title: 'LZK', date: '12.12.' }),
    { message: 'Dieses Datum gibt es nicht.' },
  );
  assert.deepEqual(w.files().goals, []);
});

test('an exam without a date gets the message that an exam needs a date', async () => {
  const w = goalMediator();
  await assert.rejects(
    w.as('kid').send(AddAppointmentCommand, { kidId: KID, type: 'exam', subject: 'fr', title: 'LZK', date: '' }),
    { message: EXAM_NEEDS_DATE },
  );
  assert.deepEqual(w.files().goals, []);
});
