import type { AgentUsage } from '../../../../shared/views/setup.ts';
import type {
  AgentCapabilities,
  AgentErrorKind,
  AgentSetupProblem,
  IAgent,
} from '../../../application/abstractions/IAgent.ts';
import type { ILogger, LogFields } from '../../../application/abstractions/ILogger.ts';
import { agentNotReady, NO_AGENT_ABLE, NO_AGENT_SEARCHES, quotaUsedUp } from '../../../application/setup/messages.ts';
import type { AgentState } from '../../../domain/agents/agentState.ts';
import {
  type AgentChoice,
  type AgentRefusal,
  type AgentStates,
  chooseAgent,
} from '../../../domain/agents/chooseAgent.ts';
import type { AgentId, AgentSettings } from '../../../domain/agents/types.ts';
import type { AgentLimits } from './AgentLimits.ts';

export type Needs = { job?: boolean } & Partial<Record<'oneShotJson' | 'multiTurn' | 'skills' | 'web', boolean>>;

export type Tried = Map<AgentId, string>;

export type Refusal = { kind: AgentErrorKind; message: string; setup?: AgentSetupProblem; resetsAt?: string };

export type AgentPoolDeps = {
  agents: Partial<Record<AgentId, IAgent>>;
  list: () => AgentSettings[];
  stateOf: AgentStates;
  limits: AgentLimits;
  programOf: (id: AgentId) => string;
  usage: (id: AgentId) => Promise<AgentUsage>;
  recheck: () => void;
  logger: ILogger;
};

const SETUP_PROBLEMS: Partial<Record<AgentState, AgentSetupProblem>> = {
  missing: 'notFound',
  loggedOut: 'notLoggedIn',
};

const covers = (capabilities: AgentCapabilities | undefined, needs: Needs): boolean =>
  !!capabilities &&
  (['oneShotJson', 'multiTurn', 'skills', 'web'] as const).every((need) => !needs[need] || capabilities[need]);

export class AgentPool {
  readonly #deps: AgentPoolDeps;
  readonly ids: readonly AgentId[];

  constructor(deps: AgentPoolDeps) {
    this.#deps = deps;
    this.ids = (Object.keys(deps.agents) as AgentId[]).filter((id) => deps.agents[id]);
  }

  agent(id: AgentId): IAgent {
    const agent = this.#deps.agents[id];
    if (!agent) throw new Error(`No adapter for the agent ${id}`);
    return agent;
  }

  isLocked(id: AgentId): boolean {
    return this.#deps.limits.lockedUntil(id) !== undefined;
  }

  // Why the tried ones too: a lock can be cleared meanwhile, and no agent gets the same order twice.
  choose(needs: Needs, tried: Tried = new Map()): AgentChoice {
    const { agents, list, stateOf, limits } = this.#deps;
    return chooseAgent(
      {
        list: list(),
        stateOf,
        runnable: this.ids,
        lockedUntil: (id) => limits.lockedUntil(id) ?? tried.get(id),
      },
      { job: needs.job, able: (id) => covers(agents[id]?.capabilities, needs) },
    );
  }

  refusal(choice: AgentRefusal, needs: Needs): Refusal {
    const { programOf, logger } = this.#deps;
    logger.warn('jobs', 'agent.none', {
      reason: choice.reason,
      ...(choice.reason === 'notReady' ? { agent: choice.id, state: choice.state } : {}),
      ...(choice.reason === 'exhausted' ? { resetsAt: choice.resetsAt } : {}),
    });
    if (choice.reason === 'notAble') return { kind: 'failed', message: needs.web ? NO_AGENT_SEARCHES : NO_AGENT_ABLE };
    if (choice.reason === 'notReady') {
      this.recheck();
      const setup = SETUP_PROBLEMS[choice.state];
      return {
        kind: 'failed',
        message: agentNotReady(programOf(choice.id), choice.state),
        ...(setup ? { setup } : {}),
      };
    }
    return {
      kind: 'exhausted',
      message: quotaUsedUp(choice.ids.map(programOf), choice.resetsAt),
      resetsAt: choice.resetsAt,
    };
  }

  // Why the usage is asked afterwards: the next agent must not wait for a program that may take seconds to answer.
  usedUp(id: AgentId, resetsAt?: string): string {
    const { limits, logger } = this.#deps;
    const until = limits.lock(id, resetsAt);
    const resetKnown = Date.parse(until) === Date.parse(resetsAt ?? '');
    logger.warn(id, 'agent.locked', { agent: id, until, resetKnown });
    if (!resetKnown) void this.#askReset(id);
    return until;
  }

  // Why the earliest reset: the usage does not say which bucket refused; if a later one did, the next call locks again.
  async #askReset(id: AgentId): Promise<void> {
    const { usage, limits, logger } = this.#deps;
    try {
      const { buckets } = await usage(id);
      const resets = buckets.flatMap((b) => (b.remaining <= 0 && b.resetsAt ? [b.resetsAt] : []));
      const [reset] = resets.sort((a, b) => Date.parse(a) - Date.parse(b));
      if (reset) limits.extend(id, reset);
    } catch (e) {
      logger.warn(id, 'agent.usage.failed', { agent: id }, e);
    }
  }

  warned(id: AgentId, resetsAt?: string): void {
    this.#deps.limits.warn(id, resetsAt);
  }

  recheck(): void {
    this.#deps.recheck();
  }

  switched(from: AgentId, to: AgentId, fields: LogFields): void {
    this.#deps.logger.info(to, 'agent.switched', { from, to, reason: 'exhausted', ...fields });
  }
}
