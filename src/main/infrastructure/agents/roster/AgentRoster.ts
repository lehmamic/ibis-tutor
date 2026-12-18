import type {
  AgentCapabilities,
  AgentConversationJob,
  AgentEvent,
  AgentReply,
  AgentSession,
  AgentTask,
  IAgent,
} from '../../../application/abstractions/IAgent.ts';
import { AGENT_EFFORTS, type AgentId } from '../../../domain/agents/types.ts';
import { CANCELLED } from '../../../domain/material/MaterialJob.ts';
import { agentWording } from '../shared/agentWording.ts';
import { AgentPool, type AgentPoolDeps, type Needs, type Tried } from './AgentPool.ts';
import { RosterSession } from './RosterSession.ts';

const needsOf = ({ schema, access }: AgentTask): Needs => ({
  job: true,
  oneShotJson: !!schema,
  skills: !!access?.skills,
  web: !!access?.web,
});

export class AgentRoster implements IAgent {
  // Why one wording: an order is rendered before the agent is chosen, so every adapter words it alike (ADR-035).
  readonly wording = agentWording;
  readonly capabilities: AgentCapabilities;
  readonly #pool: AgentPool;

  constructor(deps: AgentPoolDeps) {
    this.#pool = new AgentPool(deps);
    const all = this.#pool.ids.map((id) => this.#pool.agent(id).capabilities);
    this.capabilities = {
      oneShotJson: all.some((c) => c.oneShotJson),
      multiTurn: all.some((c) => c.multiTurn),
      appTools: 'http',
      skills: all.some((c) => c.skills),
      web: all.some((c) => c.web),
      effortLevels: AGENT_EFFORTS,
      limitEvents: all.some((c) => c.limitEvents),
    };
  }

  async ask(task: AgentTask): Promise<AgentReply> {
    const pool = this.#pool;
    const needs = needsOf(task);
    const tried: Tried = new Map();
    for (;;) {
      const choice = pool.choose(needs, tried);
      if ('reason' in choice) {
        const { message, ...refusal } = pool.refusal(choice, needs);
        task.onEvent?.({ type: 'error', ...refusal, message, ended: true });
        return { ok: false, ...refusal, error: message };
      }
      const { id, insteadOf } = choice;
      if (insteadOf)
        pool.switched(insteadOf, id, {
          kind: task.kind,
          jobId: task.jobId,
          correlationId: task.access?.appTools?.callId,
        });
      task.onEvent?.({ type: 'activity', activity: { type: 'agent', agent: id, ...(insteadOf ? { insteadOf } : {}) } });
      const reply = await pool.agent(id).ask(this.#heard(id, task));
      if (!reply.ok && reply.setup) pool.recheck();
      if (reply.ok || reply.kind !== 'exhausted') return reply;
      tried.set(id, pool.usedUp(id, reply.resetsAt));
      if (task.signal?.aborted) {
        task.onEvent?.({ type: 'error', kind: 'cancelled', message: CANCELLED, ended: true });
        return { ok: false, kind: 'cancelled', error: CANCELLED };
      }
    }
  }

  // Why the used-up quota is kept back: the order is not over yet, the next agent may finish it.
  #heard(id: AgentId, task: AgentTask): AgentTask {
    const { onEvent } = task;
    if (!onEvent) return task;
    return {
      ...task,
      onEvent: (event: AgentEvent) => {
        if (event.type === 'limit' && event.level === 'warning') this.#pool.warned(id, event.resetsAt);
        if (event.type === 'error' && event.kind === 'exhausted') return;
        onEvent(event);
      },
    };
  }

  converse(job: AgentConversationJob): AgentSession {
    return new RosterSession(this.#pool, job);
  }
}
