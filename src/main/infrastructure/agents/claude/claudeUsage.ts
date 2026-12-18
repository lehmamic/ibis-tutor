import { numberOf, objectOf } from './claudeEvents.ts';

export type CallUsage = {
  inputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  outputTokens?: number;
  turns?: number;
};

// Why these four: Claude Code caches the prompt, so input_tokens alone counts only the few tokens outside the cache.
export function usageOf(result: Record<string, unknown>): CallUsage {
  const usage = objectOf(result.usage);
  const counted: [keyof CallUsage, number | undefined][] = [
    ['inputTokens', numberOf(usage?.input_tokens)],
    ['cacheReadTokens', numberOf(usage?.cache_read_input_tokens)],
    ['cacheWriteTokens', numberOf(usage?.cache_creation_input_tokens)],
    ['outputTokens', numberOf(usage?.output_tokens)],
    ['turns', numberOf(result.num_turns)],
  ];
  return Object.fromEntries(counted.filter(([, value]) => value !== undefined));
}

// Why a sum: each turn of a conversation reports only its own tokens.
export function addUsage(sum: CallUsage, more: CallUsage): CallUsage {
  const total = { ...sum };
  for (const [name, value] of Object.entries(more) as [keyof CallUsage, number][])
    total[name] = (total[name] ?? 0) + value;
  return total;
}
