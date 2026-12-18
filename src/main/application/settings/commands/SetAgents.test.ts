import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetAgentsCommand } from './SetAgents.ts';

const claude = { id: 'claude' as const, enabled: true };

test('the parents save the model and the effort of an agent; the list comes back in order', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetAgentsCommand, { agents: [{ ...claude, model: 'opus', effort: 'high' }] });
  assert.deepEqual(w.state.saved.agents, [{ id: 'claude', enabled: true, model: 'opus', effort: 'high' }]);
  assert.equal(view.length, 2);
  assert.equal(view[0].isDefault, true);
  assert.equal(view[0].model, 'opus');
  assert.equal(view[0].effort, 'high');
});

test('a save keeps the jobs flag the window does not send', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  await w.mediator.send(SetAgentsCommand, { agents: [{ ...claude, jobs: false }] });
  await w.mediator.send(SetAgentsCommand, { agents: [{ ...claude, model: 'haiku' }] });
  assert.deepEqual(w.state.saved.agents, [{ id: 'claude', enabled: true, model: 'haiku', jobs: false }]);
});

test('the schema refuses unknown or doubled agents, no enabled agent, a bad model name and an unknown effort', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const refuse = (agents: unknown, message: RegExp = /./) =>
    assert.rejects(w.mediator.send(SetAgentsCommand, { agents } as never), message);
  await refuse([{ id: 'robot', enabled: true }]);
  await refuse([claude, claude], /nur einmal/);
  await refuse([{ ...claude, enabled: false }], /Mindestens ein Agent/);
  await refuse([{ ...claude, model: 'rm -rf /' }], /Diesen Modellnamen kennt Ibis nicht/);
  await refuse([{ ...claude, effort: 'max' }]);
  await refuse([]);
  assert.equal(w.state.saved.agents, undefined);
});

test('an agent Ibis cannot work with yet may be in the list, but not be the only one switched on', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const antigravity = { id: 'antigravity' as const, enabled: true };
  await assert.rejects(
    w.mediator.send(SetAgentsCommand, { agents: [{ ...claude, enabled: false }, antigravity] }),
    /arbeiten kann, muss eingeschaltet/,
  );
  assert.equal(w.state.saved.agents, undefined);
  const view = await w.mediator.send(SetAgentsCommand, { agents: [antigravity, claude] });
  assert.deepEqual(
    view.map((a) => [a.id, a.runnable, a.isDefault]),
    [
      ['antigravity', false, false],
      ['claude', true, true],
    ],
  );
  assert.deepEqual(w.state.setupSteps, ['agentsChanged']);
});

test('only the parents change the agents', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetAgentsCommand, { agents: [claude] }), { message: PARENTS_NEEDED });
});
