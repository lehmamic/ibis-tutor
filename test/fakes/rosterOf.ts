import type { IAgent } from '../../src/main/application/abstractions/IAgent.ts';
import type { AgentState } from '../../src/main/domain/agents/agentState.ts';
import type { AgentId, AgentSettings } from '../../src/main/domain/agents/types.ts';
import { AgentLimits } from '../../src/main/infrastructure/agents/roster/AgentLimits.ts';
import { AgentRoster } from '../../src/main/infrastructure/agents/roster/AgentRoster.ts';
import type { AgentUsage } from '../../src/shared/views/setup.ts';
import { FakeAgent } from './FakeAgent.ts';
import { MemoryLogger } from './MemoryLogger.ts';

export type RosterRoom = {
  list: AgentSettings[];
  states: Record<AgentId, AgentState>;
  usage: () => Promise<AgentUsage>;
};

export function rosterOf(
  first: IAgent = new FakeAgent(),
  second: IAgent = new FakeAgent(),
  room: Partial<RosterRoom> = {},
) {
  const state: RosterRoom = {
    list: [
      { id: 'claude', enabled: true },
      { id: 'antigravity', enabled: true },
    ],
    states: { claude: 'ready', antigravity: 'ready' },
    usage: async () => ({ known: false, buckets: [] }),
    ...room,
  };
  const limits = new AgentLimits();
  const logger = new MemoryLogger();
  const rechecks = { count: 0 };
  const roster = new AgentRoster({
    agents: { claude: first, antigravity: second },
    list: () => state.list,
    stateOf: (id) => state.states[id],
    limits,
    programOf: (id) => (id === 'claude' ? 'Claude Code' : 'Antigravity'),
    usage: () => state.usage(),
    recheck: () => void rechecks.count++,
    logger,
  });
  return { roster, limits, logger, rechecks, state };
}
