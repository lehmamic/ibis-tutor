// DeleteAppointment.test.ts – An exam entered as an appointment, and deleting it through the mediator.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator } from '../../../../../test/fakes/goals.ts';
import { AddAppointmentCommand } from './AddAppointment.ts';
import { DeleteAppointmentCommand } from './DeleteAppointment.ts';

const KID = 'kim';

test('an exam entered as an appointment becomes a goal; deleting it drops the goal', async () => {
  const w = goalMediator();
  const a = await w
    .as('kid')
    .send(AddAppointmentCommand, { kidId: KID, type: 'exam', subject: 'fr', title: 'Test', date: '2026-12-17' });
  assert.equal(w.files().goals[0].appointmentId, a.id);
  await w.as('kid').send(DeleteAppointmentCommand, { kidId: KID, appointmentId: a.id });
  assert.equal(w.files().goals[0].status, 'dropped');
  assert.equal(w.files().plan.filter((s) => s.status === 'open').length, 0);
});
