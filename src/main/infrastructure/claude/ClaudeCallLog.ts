import type { ClaudeFailure } from '../../../shared/views/setup.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { newId } from '../system/ids.ts';
import { stripAnsi } from '../system/stripAnsi.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

export type ClaudeCallOutcome = 'ok' | ClaudeFailure;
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
  event(): void;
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

export function startCall(kind: string, model: string | undefined, logger: ILogger = appLogger): ClaudeCall {
  const correlationId = newId('claude');
  const started = Date.now();
  const base = { correlationId, kind, model: model || 'default' };
  logger.info('claude', 'call.started', base);
  let ended = false;
  let firstEventMs: number | undefined;
  return {
    correlationId,
    turn(ok, durationMs) {
      logger.debug('claude', 'turn.finished', { ...base, ok, durationMs });
    },
    event() {
      firstEventMs ??= Date.now() - started;
    },
    end({ outcome, exitCode, signal, spawnCode, stderr }) {
      if (ended) return;
      ended = true;
      const fields = {
        ...base,
        durationMs: Date.now() - started,
        ...(firstEventMs !== undefined ? { firstEventMs } : {}),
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
