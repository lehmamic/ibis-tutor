import type { AgentView } from '../../../shared/views/settings.ts';
import { defaultAgent } from '../../domain/agents/agents.ts';
import { agentCall } from './agentCall.ts';
import type { SettingsDeps } from './SettingsDeps.ts';

export async function agentsView(deps: Pick<SettingsDeps, 'settings' | 'agents'>): Promise<AgentView[]> {
  const list = deps.settings.agents();
  const first = defaultAgent(list).id;
  const views: AgentView[] = [];
  for (const agent of list) {
    const setup = deps.agents.find((s) => s.id === agent.id);
    if (!setup) continue;
    const call = agentCall(list, setup);
    views.push({
      id: agent.id,
      label: setup.label,
      enabled: agent.enabled,
      isDefault: agent.id === first,
      model: call.model,
      savedModel: agent.model ?? null,
      fixedModel: setup.fixedModel,
      effort: agent.effort ?? null,
      models: await setup.models(),
      efforts: [...setup.efforts],
    });
  }
  return views;
}
