import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { ChooseAgentCommand } from './ChooseAgent.ts';

test('the chosen agent is switched on and comes first; the others keep their settings', async () => {
  const w = appMediator();
  w.state.password = false;
  w.state.runnableAgents = ['claude', 'antigravity'];
  w.state.saved.agents = [{ id: 'claude', enabled: true, model: 'opus' }];
  await w.mediator.send(ChooseAgentCommand, { agentId: 'antigravity' });
  assert.deepEqual(w.state.saved.agents, [
    { id: 'antigravity', enabled: true },
    { id: 'claude', enabled: true, model: 'opus' },
    { id: 'codex', enabled: false },
  ]);
  assert.deepEqual(w.state.setupSteps, ['agentsChanged']);
});

test('an agent Ibis cannot work with yet is refused', async () => {
  const w = appMediator();
  w.state.password = false;
  await assert.rejects(w.mediator.send(ChooseAgentCommand, { agentId: 'antigravity' }), /noch nicht mit Antigravity/);
  assert.equal(w.state.saved.agents, undefined);
});

test('before the first password everyone may choose, after it only the parents', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(ChooseAgentCommand, { agentId: 'claude' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await w.mediator.send(ChooseAgentCommand, { agentId: 'claude' });
});
