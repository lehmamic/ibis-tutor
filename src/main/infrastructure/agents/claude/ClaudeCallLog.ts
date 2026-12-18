import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { newId } from '../../system/ids.ts';
import { stripAnsi } from '../../system/stripAnsi.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import { skillStoreDir } from '../skillStore.ts';
import { scriptsGranted } from './claudeArgs.ts';
import { isResult } from './claudeEvents.ts';
import { toolUseReader } from './claudeToolUse.ts';
import { addUsage, type CallUsage, usageOf } from './claudeUsage.ts';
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
  turn(ok: boolean, durationMs: number, result?: Record<string, unknown>): void;
  sent(part: 'instructions' | 'prompt', text: string): void;
  answered(text: string): void;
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

export type CallContext = {
  kind: string;
  folder: string;
  model?: string;
  effort?: string;
  access?: AgentAccess;
  jobId?: string;
  kidId?: string;
};

const accessFields = (access: AgentAccess = {}) => ({
  readFiles: !!access.readFiles,
  skills: !!access.skills,
  scripts: scriptsGranted(access),
  web: !!access.web,
  appTools: !!access.appTools,
});

export function startCall(context: CallContext, logger: ILogger = appLogger): ClaudeCall {
  const { kind, folder, model, effort, access, jobId, kidId } = context;
  const correlationId = access?.appTools?.callId ?? newId('claude');
  const started = Date.now();
  const base = {
    correlationId,
    kind,
    agent: 'claude',
    model: model || 'default',
    effort: effort || 'default',
    ...(jobId ? { jobId } : {}),
    ...(kidId ? { kid: kidId } : {}),
  };
  const granted = accessFields(access);
  logger.info('claude', 'call.started', { ...base, ...granted });
  let ended = false;
  let firstEventMs: number | undefined;
  let resolvedModel: string | undefined;
  let usage: CallUsage = {};
  const tools = toolUseReader({ folder, store: skillStoreDir() }, ({ type, ...use }) =>
    logger.info('claude', type === 'skill' ? 'skill.loaded' : 'file.read', { correlationId, ...use }),
  );
  return {
    correlationId,
    turn(ok, durationMs, result = {}) {
      logger.debug('claude', 'turn.finished', { ...base, ok, durationMs, ...usageOf(result) });
    },
    sent(part, text) {
      logger.debug('claude', 'call.sent', { correlationId, part, length: text.length, content: text });
    },
    answered(text) {
      logger.debug('claude', 'call.answered', { correlationId, length: text.length, content: text });
    },
    event(event) {
      firstEventMs ??= Date.now() - started;
      resolvedModel ??= modelOf(event);
      tools.read(event);
      if (isResult(event)) usage = addUsage(usage, usageOf(event));
    },
    limit(level, resetsAt) {
      logger.warn('claude', 'call.limit', { ...base, level, ...(resetsAt ? { resetsAt } : {}) });
    },
    end({ outcome, exitCode, signal, spawnCode, stderr }) {
      if (ended) return;
      ended = true;
      const fields = {
        ...base,
        ...granted,
        durationMs: Date.now() - started,
        ...(firstEventMs !== undefined ? { firstEventMs } : {}),
        ...(resolvedModel ? { resolvedModel } : {}),
        ...usage,
        ...tools.counts(),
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
