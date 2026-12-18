import os from 'node:os';

import type { AgentLimit, AgentTestResult } from '../../../shared/views/setup.ts';
import type { IAgent } from '../../application/abstractions/IAgent.ts';

export const TEST_TIME_LIMIT_MS = 30_000;
const FAKE_DURATION_MS = 1200;

export async function testAgent(agent: Pick<IAgent, 'ask'>, fake: string | null = null): Promise<AgentTestResult> {
  if (fake === 'ready') return { ok: true, durationMs: FAKE_DURATION_MS };
  if (fake === 'missing') return { ok: false, reason: 'notFound', durationMs: 0 };
  if (fake) return { ok: false, reason: 'notLoggedIn', durationMs: FAKE_DURATION_MS };
  const started = Date.now();
  const limits: AgentLimit[] = [];
  const reply = await agent.ask({
    kind: 'test',
    instructions: 'You check that the connection works. Reply with the single word OK.',
    prompt: 'Reply with OK.',
    folder: os.tmpdir(),
    timeLimitMs: TEST_TIME_LIMIT_MS,
    onEvent: (event) => {
      if (event.type === 'limit')
        limits.push({ level: event.level, ...(event.resetsAt ? { resetsAt: event.resetsAt } : {}) });
    },
  });
  if (!reply.ok && reply.kind === 'exhausted')
    limits.push({ level: 'exhausted', ...(reply.resetsAt ? { resetsAt: reply.resetsAt } : {}) });
  const limit = limits.at(-1);
  const result = { durationMs: Date.now() - started, ...(limit ? { limit } : {}) };
  return reply.ok ? { ok: true, ...result } : { ok: false, reason: reply.setup ?? reply.kind, ...result };
}
