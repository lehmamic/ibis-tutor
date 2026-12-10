// RunSetupStep.test.ts – Setting up Claude Code and Python through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { RunSetupStepCommand } from './RunSetupStep.ts';

test('setting up Claude Code is for the parents once there is a password; python.org is open to everyone', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(RunSetupStepCommand, { step: 'install' }), { message: PARENTS_NEEDED });
  assert.equal(await w.mediator.send(RunSetupStepCommand, { step: 'pythonDownload' }), true);
  w.state.password = false;
  await w.mediator.send(RunSetupStepCommand, { step: 'install' });
  assert.deepEqual(w.state.setupSteps, ['pythonDownload', 'install']);
});
