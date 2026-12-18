import type { AgentView } from '../../../shared/views/settings.ts';
import { agentCall } from './agentCall.ts';
import type { SettingsDeps } from './SettingsDeps.ts';

export async function agentsView(
  deps: Pick<SettingsDeps, 'settings' | 'agents' | 'runnableAgents'>,
): Promise<AgentView[]> {
  const list = deps.settings.agents();
  const first = list.find((a) => a.enabled && deps.runnableAgents.includes(a.id))?.id;
  const views: AgentView[] = [];
  for (const agent of list) {
    const setup = deps.agents.find((s) => s.id === agent.id);
    if (!setup) continue;
    const call = agentCall(list, setup);
    views.push({
      id: agent.id,
      label: setup.label,
      enabled: agent.enabled,
      runnable: deps.runnableAgents.includes(agent.id),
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
