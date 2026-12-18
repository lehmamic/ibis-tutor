export type CallUsage = {
  inputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  outputTokens?: number;
  turns?: number;
};

type Counted = [keyof CallUsage, number][];

const entriesOf = (usage: CallUsage): Counted => Object.entries(usage) as Counted;

export const callUsage = (reported: Partial<Record<keyof CallUsage, unknown>>): CallUsage =>
  Object.fromEntries(Object.entries(reported).filter(([, value]) => Number.isFinite(value)));

export const addUsage = (sum: CallUsage, more: CallUsage): CallUsage => ({
  ...sum,
  ...Object.fromEntries(entriesOf(more).map(([name, value]) => [name, (sum[name] ?? 0) + value])),
});

export const usageSince = (before: CallUsage, total: CallUsage): CallUsage =>
  Object.fromEntries(entriesOf(total).map(([name, value]) => [name, value - (before[name] ?? 0)]));
