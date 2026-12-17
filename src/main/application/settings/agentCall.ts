import { agentOf } from '../../domain/agents/agents.ts';
import type { AgentEffort, AgentSettings } from '../../domain/agents/types.ts';
import type { IAgentSetup } from '../abstractions/IAgentSetup.ts';

export type AgentCall = { model: string; effort?: AgentEffort };

export function agentCall(agents: AgentSettings[], setup: IAgentSetup): AgentCall {
  const agent = agentOf(agents, setup.id);
  const model = setup.fixedModel ?? agent.model ?? setup.defaultModel;
  return agent.effort ? { model, effort: agent.effort } : { model };
}
