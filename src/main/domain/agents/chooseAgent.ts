import { cleanAgents } from './agents.ts';
import type { AgentState } from './agentState.ts';
import type { AgentId, AgentSettings } from './types.ts';

export type AgentStates = (id: AgentId) => AgentState;

export type AgentRoom = {
  list: AgentSettings[];
  stateOf: AgentStates;
  runnable: readonly AgentId[];
  lockedUntil?: (id: AgentId) => string | undefined;
};

export type AgentNeeds = { job?: boolean; able?: (id: AgentId) => boolean };

export type AgentRefusal =
  | { reason: 'notAble' }
  | { reason: 'notReady'; id: AgentId; state: AgentState }
  | { reason: 'exhausted'; ids: AgentId[]; resetsAt: string };

export type AgentChoice = { id: AgentId; insteadOf?: AgentId } | AgentRefusal;

const earliest = (times: string[]): string => times.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));

// Why an agent that is still checked counts when none is ready: jobs go on at the start before the first check ends.
function usable(agents: AgentSettings[], stateOf: AgentStates): AgentSettings[] {
  const ready = agents.filter(({ id }) => stateOf(id) === 'ready');
  return ready.length ? ready : agents.filter(({ id }) => stateOf(id) === 'checking');
}

export function chooseAgent(
  { list, stateOf, runnable, lockedUntil = () => undefined }: AgentRoom,
  { job = false, able = () => true }: AgentNeeds = {},
): AgentChoice {
  const fit = cleanAgents(list).filter(
    ({ id, enabled, jobs }) => enabled && runnable.includes(id) && !(job && jobs === false) && able(id),
  );
  if (!fit.length) return { reason: 'notAble' };
  const agents = usable(fit, stateOf);
  if (!agents.length) return { reason: 'notReady', id: fit[0].id, state: stateOf(fit[0].id) };
  const free = agents.find(({ id }) => !lockedUntil(id));
  const locks = agents.flatMap(({ id }) => lockedUntil(id) ?? []);
  if (!free) return { reason: 'exhausted', ids: agents.map(({ id }) => id), resetsAt: earliest(locks) };
  return free === agents[0] ? { id: free.id } : { id: free.id, insteadOf: agents[0].id };
}

// Why not only an agent that can work: without one the app still has to name the agent that needs the parents.
export function activeAgent(room: AgentRoom): AgentId {
  const choice = chooseAgent(room);
  if ('id' in choice) return choice.id;
  if (choice.reason === 'exhausted') return choice.ids[0];
  return cleanAgents(room.list).find(({ id }) => room.runnable.includes(id))?.id ?? 'claude';
}
