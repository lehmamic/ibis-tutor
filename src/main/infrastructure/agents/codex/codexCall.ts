import type { AgentEffort } from '../../../domain/agents/types.ts';
import type { CallSettings, LoggedAgent } from '../shared/agentCallLog.ts';
import { type CallUsage, callUsage } from '../shared/callUsage.ts';
import { objectOf, textOf } from '../shared/jsonFields.ts';
import { NOTIFICATION } from './codexProtocol.ts';
import { codexToolUseReader } from './codexToolUse.ts';

export type CodexEffort = 'low' | 'medium' | 'high';
export type CodexCallSettings = CallSettings & { model: string; effort?: CodexEffort };

const EFFORTS: Record<AgentEffort, CodexEffort> = { low: 'low', normal: 'medium', high: 'high' };

export const codexEffort = (effort: AgentEffort | undefined): CodexEffort | undefined =>
  effort ? EFFORTS[effort] : undefined;

export const modelOfStart = (message: Record<string, unknown>): string | undefined =>
  textOf(objectOf(message.result).model) || undefined;

function usageOf({ method, params }: Record<string, unknown>): CallUsage | undefined {
  if (method !== NOTIFICATION.tokenUsage) return undefined;
  const total = objectOf(objectOf(objectOf(params).tokenUsage).total);
  return callUsage({
    inputTokens: total.inputTokens,
    cacheReadTokens: total.cachedInputTokens,
    cacheWriteTokens: total.cacheWriteInputTokens,
    outputTokens: total.outputTokens,
  });
}

export const CODEX: LoggedAgent = {
  agent: 'codex',
  modelOf: modelOfStart,
  usageOf,
  usageCounts: 'conversation',
  toolUseReader: codexToolUseReader,
};
