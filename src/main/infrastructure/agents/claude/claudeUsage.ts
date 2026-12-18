import { type CallUsage, callUsage } from '../shared/callUsage.ts';
import { isResult, objectOf } from './claudeEvents.ts';

// Why these four: Claude Code caches the prompt, so input_tokens alone counts only the few tokens outside the cache.
export function usageOf(event: Record<string, unknown>): CallUsage | undefined {
  if (!isResult(event)) return undefined;
  const usage = objectOf(event.usage);
  return callUsage({
    inputTokens: usage?.input_tokens,
    cacheReadTokens: usage?.cache_read_input_tokens,
    cacheWriteTokens: usage?.cache_creation_input_tokens,
    outputTokens: usage?.output_tokens,
    turns: event.num_turns,
  });
}
