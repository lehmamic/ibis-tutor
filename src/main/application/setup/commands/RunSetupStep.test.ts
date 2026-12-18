import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { RunSetupStepCommand } from './RunSetupStep.ts';

test('setting up an agent is for the parents once there is a password; python.org is open to everyone', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(RunSetupStepCommand, { step: 'install', agentId: 'claude' }), {
    message: PARENTS_NEEDED,
  });
  assert.equal(await w.mediator.send(RunSetupStepCommand, { step: 'pythonDownload' }), true);
  w.state.password = false;
  await w.mediator.send(RunSetupStepCommand, { step: 'install', agentId: 'claude' });
  assert.deepEqual(w.state.setupSteps, ['pythonDownload', 'install claude']);
});

test('a step names a known agent, and only a login with a code asks for one', async () => {
  const w = appMediator();
  w.state.password = false;
  await assert.rejects(w.mediator.send(RunSetupStepCommand, { step: 'install', agentId: 'robot' } as never));
  await w.mediator.send(RunSetupStepCommand, { step: 'login', agentId: 'antigravity' });
  await w.mediator.send(RunSetupStepCommand, { step: 'login', agentId: 'antigravity', withCode: true });
  assert.deepEqual(w.state.setupSteps, ['login antigravity', 'login antigravity with code']);
});
