import type { AgentEvent } from '../../../application/abstractions/IAgent.ts';
import { activityReader } from './claudeActivity.ts';

type StreamEvent = Record<string, unknown>;

const LIMIT_LEVELS: Record<string, 'warning' | 'exhausted'> = { allowed_warning: 'warning', rejected: 'exhausted' };

export const objectOf = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

export const numberOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const SECONDS_TO_MS = 1000;

type LimitEvent = Extract<AgentEvent, { type: 'limit' }>;

function limitOf(event: StreamEvent): LimitEvent | null {
  if (event.type !== 'rate_limit_event') return null;
  const info = objectOf(event.rate_limit_info);
  const level = typeof info?.status === 'string' ? LIMIT_LEVELS[info.status] : undefined;
  if (!level) return null;
  const resetsAt = numberOf(info?.resetsAt);
  return resetsAt === undefined
    ? { type: 'limit', level }
    : { type: 'limit', level, resetsAt: new Date(resetsAt * SECONDS_TO_MS).toISOString() };
}

// Why overage is no refusal: Claude goes on with paid usage, so a later failure has another cause.
export const refusalOf = (event: StreamEvent): LimitEvent | null => {
  if (objectOf(event.rate_limit_info)?.isUsingOverage === true) return null;
  const limit = limitOf(event);
  return limit?.level === 'exhausted' ? limit : null;
};

function usageOfResult(event: StreamEvent): AgentEvent {
  const usage = objectOf(event.usage);
  const model = Object.keys(objectOf(event.modelUsage) ?? {})[0];
  const inputTokens = numberOf(usage?.input_tokens);
  const outputTokens = numberOf(usage?.output_tokens);
  return {
    type: 'usage',
    ...(model ? { model } : {}),
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
  };
}

export function textOf(event: StreamEvent): string {
  const content = objectOf(event.message)?.content;
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => objectOf(block))
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => String(block?.text))
    .join('');
}

export const isResult = (event: StreamEvent): boolean =>
  event.type === 'result' || (event.type === undefined && 'is_error' in event);

// Why a reader per call: the activity of a Read is only known when its result arrives in a later event.
export function eventReader(onEvent: (event: AgentEvent) => void): (event: StreamEvent) => void {
  const activity = activityReader((a) => onEvent({ type: 'activity', activity: a }));
  return (event) => {
    if (event.type === 'rate_limit_event') {
      const limit = limitOf(event);
      if (limit) onEvent(limit);
      return;
    }
    if (event.type === 'system' && event.subtype === 'init' && typeof event.model === 'string')
      return onEvent({ type: 'usage', model: event.model });
    if (isResult(event)) return onEvent(usageOfResult(event));
    if (event.type === 'assistant') {
      const text = textOf(event);
      if (text) onEvent({ type: 'text', text });
    }
    activity(event);
  };
}
