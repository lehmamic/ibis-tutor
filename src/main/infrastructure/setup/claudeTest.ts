import os from 'node:os';

import type { ClaudeTestResult } from '../../../shared/views/setup.ts';
import type { IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';

export const TEST_TIME_LIMIT_MS = 30_000;
const FAKE_DURATION_MS = 1200;

export async function testClaude(
  runner: IClaudeRunner,
  fake: string | undefined = process.env.IBIS_TOOLS_FAKE,
): Promise<ClaudeTestResult> {
  if (fake === 'ready') return { ok: true, durationMs: FAKE_DURATION_MS };
  if (fake === 'missing') return { ok: false, reason: 'notFound', durationMs: 0 };
  if (fake === 'loggedOut') return { ok: false, reason: 'notLoggedIn', durationMs: FAKE_DURATION_MS };
  const started = Date.now();
  const reply = await runner.ask({
    kind: 'test',
    instructions: 'You check that Claude Code works. Reply with the single word OK.',
    prompt: 'Reply with OK.',
    folder: os.tmpdir(),
    tools: [],
    timeLimitMs: TEST_TIME_LIMIT_MS,
  });
  const durationMs = Date.now() - started;
  return reply.ok ? { ok: true, durationMs } : { ok: false, reason: reply.reason, durationMs };
}
