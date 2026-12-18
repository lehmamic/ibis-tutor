import type { CallSettings, LoggedAgent } from '../shared/agentCallLog.ts';
import { type CallUsage, callUsage } from '../shared/callUsage.ts';
import { objectOf } from '../shared/jsonFields.ts';
import type { AgyEffort } from './agyArgs.ts';
import { modelOfInit } from './agyEvents.ts';
import { agyToolUseReader } from './agyToolUse.ts';

export type AgyCallSettings = CallSettings & { model: string; effort?: AgyEffort };

function usageOf(event: Record<string, unknown>): CallUsage | undefined {
  if (event.event !== 'result') return undefined;
  const result = objectOf(event.result);
  const usage = objectOf(result.usage);
  return callUsage({
    inputTokens: usage.input_tokens,
    cacheReadTokens: usage.cache_read_tokens,
    outputTokens: usage.output_tokens,
    turns: result.num_turns,
  });
}

export const ANTIGRAVITY: LoggedAgent = {
  agent: 'antigravity',
  modelOf: modelOfInit,
  usageOf,
  usageCounts: 'conversation',
  toolUseReader: agyToolUseReader,
};
