import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator, fakeAgentSetup } from '../../../../../test/fakes/app.ts';
import type { IAgentSetup } from '../../abstractions/IAgentSetup.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { GetAgentsQuery, GetAgentsQueryHandler } from './GetAgents.ts';

test('the agents come with the models their adapter offers, the default model and the default marker', async () => {
  const w = appMediator();
  const [agent] = await w.mediator.send(GetAgentsQuery, {});
  assert.deepEqual(agent, {
    id: 'claude',
    label: 'Claude',
    enabled: true,
    runnable: true,
    isDefault: true,
    model: 'sonnet',
    savedModel: null,
    fixedModel: null,
    effort: null,
    models: await fakeAgentSetup.models(),
    efforts: ['low', 'normal', 'high'],
  });
});

test('a fixed model wins over the saved one and is shown as fixed', async () => {
  const fixed: IAgentSetup = { ...fakeAgentSetup, fixedModel: 'haiku' };
  const deps = {
    settings: { agents: () => [{ id: 'claude', enabled: true, model: 'opus', effort: 'low' }] },
    agents: [fixed],
    runnableAgents: ['claude'],
  } as unknown as SettingsDeps;
  const [agent] = await new GetAgentsQueryHandler(deps).handle({});
  assert.equal(agent.model, 'haiku');
  assert.equal(agent.savedModel, 'opus');
  assert.equal(agent.fixedModel, 'haiku');
  assert.equal(agent.effort, 'low');
});

test('an agent without an adapter is left out', async () => {
  const deps = {
    settings: { agents: () => [{ id: 'claude', enabled: true }] },
    agents: [],
    runnableAgents: [],
  } as unknown as SettingsDeps;
  assert.deepEqual(await new GetAgentsQueryHandler(deps).handle({}), []);
});
