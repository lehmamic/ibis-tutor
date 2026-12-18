import { cleanAgents } from './agents.ts';
import type { AgentState } from './agentState.ts';
import type { AgentId, AgentSettings } from './types.ts';

export type AgentStates = (id: AgentId) => AgentState;

// Why not only a ready agent: without one the app still has to name the agent that needs the parents.
export function activeAgent(list: AgentSettings[], stateOf: AgentStates, runnable: readonly AgentId[]): AgentId {
  const agents = cleanAgents(list).filter((agent) => runnable.includes(agent.id));
  const enabled = agents.filter((agent) => agent.enabled);
  const active = enabled.find((agent) => stateOf(agent.id) === 'ready') ?? enabled[0] ?? agents[0];
  return active?.id ?? 'claude';
}
