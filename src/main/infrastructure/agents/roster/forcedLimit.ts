import type { AgentConversationJob, AgentSession, IAgent } from '../../../application/abstractions/IAgent.ts';
import type { AgentId } from '../../../domain/agents/types.ts';
import { errorEvent, failedReply } from '../shared/agentProcess.ts';

const MINUTE_MS = 60_000;
const FORCED = 'Forced by IBIS_LIMIT_FAKE';

type Forced = { resetsAt?: string };

export function forcedLimitOf(fake: string | undefined, id: AgentId): Forced | null {
  for (const part of (fake ?? '').split(',')) {
    const [name, minutes] = part.split('=').map((text) => text.trim());
    if (name !== id) continue;
    const ms = Number(minutes) * MINUTE_MS;
    return ms > 0 ? { resetsAt: new Date(Date.now() + ms).toISOString() } : {};
  }
  return null;
}

// Why opened at the first message: while the limit is forced, no process of the agent may start.
function conversation(agent: IAgent, job: AgentConversationJob, forced: () => Forced | null): AgentSession {
  let session: AgentSession | null = null;
  let closed = false;
  return {
    send(text) {
      if (closed) return;
      const limit = forced();
      if (limit) {
        queueMicrotask(() => {
          if (!closed) job.onEvent(errorEvent('exhausted', FORCED, false, limit.resetsAt));
        });
        return;
      }
      session ??= agent.converse(job);
      session.send(text);
    },
    cancel() {
      closed = true;
      session?.cancel();
    },
    close() {
      closed = true;
      session?.close();
    },
  };
}

// Why read at each call: the live script forces the limit in the middle of a conversation.
export function withForcedLimit(id: AgentId, agent: IAgent, fake = () => process.env.IBIS_LIMIT_FAKE): IAgent {
  const forced = () => forcedLimitOf(fake(), id);
  return {
    capabilities: agent.capabilities,
    wording: agent.wording,
    async ask(task) {
      const limit = forced();
      if (!limit) return agent.ask(task);
      task.onEvent?.(errorEvent('exhausted', FORCED, true, limit.resetsAt));
      return failedReply('exhausted', FORCED, limit.resetsAt);
    },
    converse: (job) => conversation(agent, job, forced),
  };
}
