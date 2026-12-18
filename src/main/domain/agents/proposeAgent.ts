import type { AgentState } from './agentState.ts';
import type { AgentStates } from './chooseAgent.ts';
import { AGENT_IDS, type AgentId } from './types.ts';

const INSTALLED: readonly AgentState[] = ['loggedOut', 'tooOld'];

export function proposeAgent(stateOf: AgentStates, runnable: readonly AgentId[]): AgentId {
  const agents = AGENT_IDS.filter((id) => runnable.includes(id));
  return (
    agents.find((id) => stateOf(id) === 'ready') ??
    agents.find((id) => INSTALLED.includes(stateOf(id))) ??
    agents[0] ??
    'claude'
  );
}
