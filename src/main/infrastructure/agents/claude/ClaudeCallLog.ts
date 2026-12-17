import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { newId } from '../../system/ids.ts';
import { stripAnsi } from '../../system/stripAnsi.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import type { CallFailure } from './failureOf.ts';

export type ClaudeCallOutcome = 'ok' | CallFailure;
export type CallFinish = {
  outcome: ClaudeCallOutcome;
  exitCode?: number | null;
  signal?: string;
  spawnCode?: string;
  stderr?: string;
};
export type ClaudeCall = {
  correlationId: string;
  turn(ok: boolean, durationMs: number): void;
  event(event: Record<string, unknown>): void;
  limit(level: 'warning' | 'exhausted', resetsAt?: string): void;
  end(finish: CallFinish): void;
};

export const STDERR_TAIL_CHARS = 300;
const CALM_OUTCOMES: ClaudeCallOutcome[] = ['ok', 'cancelled'];

export const stderrTail = (stderr: string | undefined): string | undefined => {
  const tail = stripAnsi(stderr ?? '')
    .trim()
    .slice(-STDERR_TAIL_CHARS);
  return tail || undefined;
};

const modelOf = (event: Record<string, unknown>): string | undefined =>
  event.type === 'system' && event.subtype === 'init' && typeof event.model === 'string' ? event.model : undefined;

export type CallSettings = { model?: string; effort?: string };

export function startCall(kind: string, { model, effort }: CallSettings, logger: ILogger = appLogger): ClaudeCall {
  const correlationId = newId('claude');
  const started = Date.now();
  const base = { correlationId, kind, agent: 'claude', model: model || 'default', effort: effort || 'default' };
  logger.info('claude', 'call.started', base);
  let ended = false;
  let firstEventMs: number | undefined;
  let resolvedModel: string | undefined;
  return {
    correlationId,
    turn(ok, durationMs) {
      logger.debug('claude', 'turn.finished', { ...base, ok, durationMs });
    },
    event(event) {
      firstEventMs ??= Date.now() - started;
      resolvedModel ??= modelOf(event);
    },
    limit(level, resetsAt) {
      logger.warn('claude', 'call.limit', { ...base, level, ...(resetsAt ? { resetsAt } : {}) });
    },
    end({ outcome, exitCode, signal, spawnCode, stderr }) {
      if (ended) return;
      ended = true;
      const fields = {
        ...base,
        durationMs: Date.now() - started,
        ...(firstEventMs !== undefined ? { firstEventMs } : {}),
        ...(resolvedModel ? { resolvedModel } : {}),
        exitCode: exitCode ?? null,
        outcome,
        ...(signal ? { signal } : {}),
        ...(spawnCode ? { spawnCode } : {}),
        stderrTail: stderrTail(stderr),
      };
      if (CALM_OUTCOMES.includes(outcome)) logger.info('claude', 'call.finished', fields);
      else logger.warn('claude', 'call.finished', fields);
    },
  };
}
