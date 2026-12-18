import type { ILogger, LogArea } from '../../../application/abstractions/ILogger.ts';
import { newId } from '../../system/ids.ts';
import { stripAnsi } from '../../system/stripAnsi.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import type { CallFailure } from './agentFailure.ts';

export type AgentCallOutcome = 'ok' | CallFailure;
export type CallFinish = {
  outcome: AgentCallOutcome;
  exitCode?: number | null;
  signal?: string;
  spawnCode?: string;
  stderr?: string;
};
export type AgentCall = {
  correlationId: string;
  turn(ok: boolean, durationMs: number): void;
  event(event: Record<string, unknown>): void;
  limit(level: 'warning' | 'exhausted', resetsAt?: string): void;
  end(finish: CallFinish): void;
};

export const STDERR_TAIL_CHARS = 300;
const CALM_OUTCOMES: AgentCallOutcome[] = ['ok', 'cancelled'];

export const stderrTail = (stderr: string | undefined): string | undefined => {
  const tail = stripAnsi(stderr ?? '')
    .trim()
    .slice(-STDERR_TAIL_CHARS);
  return tail || undefined;
};

export type CallSettings = { model?: string; effort?: string };

export type LoggedAgent = {
  agent: Extract<LogArea, 'claude' | 'antigravity'>;
  modelOf: (event: Record<string, unknown>) => string | undefined;
};

export function startAgentCall(
  { agent, modelOf }: LoggedAgent,
  kind: string,
  { model, effort }: CallSettings,
  logger: ILogger = appLogger,
): AgentCall {
  const correlationId = newId(agent);
  const started = Date.now();
  const base = { correlationId, kind, agent, model: model || 'default', effort: effort || 'default' };
  logger.info(agent, 'call.started', base);
  let ended = false;
  let firstEventMs: number | undefined;
  let resolvedModel: string | undefined;
  return {
    correlationId,
    turn(ok, durationMs) {
      logger.debug(agent, 'turn.finished', { ...base, ok, durationMs });
    },
    event(event) {
      firstEventMs ??= Date.now() - started;
      resolvedModel ??= modelOf(event);
    },
    limit(level, resetsAt) {
      logger.warn(agent, 'call.limit', { ...base, level, ...(resetsAt ? { resetsAt } : {}) });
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
      if (CALM_OUTCOMES.includes(outcome)) logger.info(agent, 'call.finished', fields);
      else logger.warn(agent, 'call.finished', fields);
    },
  };
}
