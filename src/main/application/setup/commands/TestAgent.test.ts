import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { TestAgentCommand } from './TestAgent.ts';

test('the test call is for the parents once there is a password', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(TestAgentCommand, { agentId: 'claude' }), { message: PARENTS_NEEDED });
  assert.deepEqual(w.state.setupSteps, []);
  w.state.password = false;
  assert.deepEqual(await w.mediator.send(TestAgentCommand, { agentId: 'claude' }), { ok: true, durationMs: 1200 });
  assert.deepEqual(w.state.setupSteps, ['test claude']);
});
