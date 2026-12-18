import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { CheckAgentUsageCommand } from './CheckAgentUsage.ts';

test('the quota of an agent is for the parents once there is a password', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(CheckAgentUsageCommand, { agentId: 'antigravity' }), {
    message: PARENTS_NEEDED,
  });
  w.state.password = false;
  assert.deepEqual(await w.mediator.send(CheckAgentUsageCommand, { agentId: 'antigravity' }), {
    known: true,
    buckets: [],
  });
  assert.deepEqual(w.state.setupSteps, ['usage antigravity']);
});
