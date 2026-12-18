import type { AgentUsage, QuotaBucket } from '../../../../shared/views/setup.ts';
import type { AgentModelChoice } from '../../../application/abstractions/IAgentSetup.ts';
import { validModelName } from '../../../domain/agents/agents.ts';

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const listOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(objectOf) : []);

export const readModels = (out: string): AgentModelChoice[] =>
  out
    .split('\n')
    .map((line) => line.split('\t').map((part) => part.trim()))
    .filter(([id, label]) => validModelName(id) && label)
    .map(([id, label]) => ({ id, label, hint: '' }));

export const readAccount = (out: string): string | undefined =>
  /signed in as (\S+@\S+)/i.exec(out)?.[1].replace(/\.$/, '').slice(0, 80);

function readBucket(raw: Record<string, unknown>, group: unknown): QuotaBucket[] {
  const remaining = raw.remaining_fraction;
  if (typeof remaining !== 'number' || !Number.isFinite(remaining)) return [];
  const resetsAt = typeof raw.reset_time === 'string' && !Number.isNaN(Date.parse(raw.reset_time)) && raw.reset_time;
  return [
    {
      name: String(group ?? raw.name ?? ''),
      remaining: Math.min(1, Math.max(0, remaining)),
      ...(resetsAt ? { resetsAt } : {}),
    },
  ];
}

export function readUsage(out: string): AgentUsage {
  try {
    const data = objectOf(objectOf(JSON.parse(out.slice(out.indexOf('{')))).command).data;
    const buckets = listOf(objectOf(data).groups).flatMap((group) =>
      listOf(group.buckets).flatMap((bucket) => readBucket(bucket, group.name)),
    );
    return { known: buckets.length > 0, buckets };
  } catch {
    // Why silent: an output this version does not know counts as "no quota reported", never as an error.
    return { known: false, buckets: [] };
  }
}
