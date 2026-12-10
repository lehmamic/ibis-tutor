// InstallUpdate.test.ts – Installing an update through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { InstallUpdateCommand } from './InstallUpdate.ts';

test('an update that is downloaded may be installed by everyone, one that was only found needs the parents', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(InstallUpdateCommand, {}), { message: PARENTS_NEEDED });
  w.state.updateReady = true;
  await w.mediator.send(InstallUpdateCommand, {});
  assert.deepEqual(w.state.setupSteps, ['installed']);
});
