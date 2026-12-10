// SetMode.test.ts – Kids or adults, through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetModeCommand } from './SetMode.ts';

test('the mode: free at the very first start, later for the parents, and kids only with a password', async () => {
  const w = appMediator();
  w.state.firstStart = true;
  w.state.password = false;
  await w.mediator.send(SetModeCommand, { mode: 'adults' });
  assert.equal(w.state.saved.mode, 'adults');
  assert.equal(w.state.approved, 1, 'adults take over the waiting material');
  w.state.firstStart = false;
  await assert.rejects(w.mediator.send(SetModeCommand, { mode: 'kids' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetModeCommand, { mode: 'kids' }), {
    message: 'Lege zuerst ein Eltern-Passwort fest.',
  });
});
