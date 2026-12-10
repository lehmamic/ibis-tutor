// SetPassword.test.ts – The parents' password through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetPasswordCommand } from './SetPassword.ts';

test('a password: the first one is free, changing it needs the parents', async () => {
  const w = appMediator();
  w.state.password = false;
  await w.mediator.send(SetPasswordCommand, { password: 'geheim' });
  assert.equal(w.state.lockOpen, true);
  await assert.rejects(w.mediator.send(SetPasswordCommand, { password: 'neu' }), { message: PARENTS_NEEDED });
});
