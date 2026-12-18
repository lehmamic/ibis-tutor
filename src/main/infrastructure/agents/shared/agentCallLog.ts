import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import type { ILogger, LogArea } from '../../../application/abstractions/ILogger.ts';
import { newId } from '../../system/ids.ts';
import { stripAnsi } from '../../system/stripAnsi.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import { skillStoreDir } from '../skillStore.ts';
import type { CallFailure } from './agentFailure.ts';
import { grantsScripts } from './appTools.ts';
import { addUsage, type CallUsage, usageSince } from './callUsage.ts';
import { redact } from './redact.ts';
import type { ToolUse, ToolUseFolders, ToolUseReader } from './toolUse.ts';

export type AgentCallOutcome = 'ok' | CallFailure;
export type CallFinish = {
  outcome: AgentCallOutcome;
  exitCode?: number | null;
  signal?: string;
  spawnCode?: string;
  stderr?: string;
  reason?: string;
};
export type AgentCall = {
  correlationId: string;
  turn(ok: boolean, durationMs: number, reason?: string): void;
  sent(part: 'instructions' | 'prompt', text: string): void;
  answered(text: string): void;
  event(event: Record<string, unknown>): void;
  limit(level: 'warning' | 'exhausted', resetsAt?: string): void;
  end(finish: CallFinish): void;
};

export const STDERR_TAIL_CHARS = 300;
export const REASON_CHARS = 300;
const CALM_OUTCOMES: AgentCallOutcome[] = ['ok', 'cancelled'];

export const stderrTail = (stderr: string | undefined): string | undefined => {
  const tail = stripAnsi(stderr ?? '')
    .trim()
    .slice(-STDERR_TAIL_CHARS);
  return tail || undefined;
};

const reasonField = (reason: string | undefined): { reason?: string } => {
  const text = redact(stripAnsi(reason ?? ''))
    .trim()
    .slice(0, REASON_CHARS);
  return text ? { reason: text } : {};
};

export type CallSettings = { model?: string; effort?: string };

export type CallContext = CallSettings & {
  kind: string;
  folder: string;
  access?: AgentAccess;
  jobId?: string;
  kidId?: string;
};

export type LoggedAgent = {
  agent: Extract<LogArea, 'claude' | 'antigravity' | 'codex'>;
  modelOf: (event: Record<string, unknown>) => string | undefined;
  usageOf: (event: Record<string, unknown>) => CallUsage | undefined;
  usageCounts: 'turn' | 'conversation';
  toolUseReader: (folders: ToolUseFolders, onUse: (use: ToolUse) => void) => ToolUseReader;
};

const accessFields = (access: AgentAccess = {}) => ({
  readFiles: !!access.readFiles,
  skills: !!access.skills,
  scripts: grantsScripts(access),
  web: !!access.web,
  appTools: !!access.appTools,
});

export function startAgentCall(
  { agent, modelOf, usageOf, usageCounts, toolUseReader }: LoggedAgent,
  { kind, folder, model, effort, access, jobId, kidId }: CallContext,
  logger: ILogger = appLogger,
): AgentCall {
  const correlationId = access?.appTools?.callId ?? newId(agent);
  const started = Date.now();
  const base = {
    correlationId,
    kind,
    agent,
    model: model || 'default',
    effort: effort || 'default',
    ...(jobId ? { jobId } : {}),
    ...(kidId ? { kid: kidId } : {}),
  };
  const granted = accessFields(access);
  logger.info(agent, 'call.started', { ...base, ...granted });
  let ended = false;
  let firstEventMs: number | undefined;
  let resolvedModel: string | undefined;
  let usage: CallUsage = {};
  let turnUsage: CallUsage = {};
  const tools = toolUseReader({ folder, store: skillStoreDir() }, ({ type, ...use }) =>
    logger.info(agent, type === 'skill' ? 'skill.loaded' : 'file.read', { correlationId, ...use }),
  );
  const count = (reported: CallUsage) => {
    turnUsage = usageCounts === 'turn' ? reported : usageSince(usage, reported);
    usage = addUsage(usage, turnUsage);
  };
  return {
    correlationId,
    turn(ok, durationMs, reason) {
      const fields = { ...base, ok, durationMs, ...turnUsage };
      if (ok) logger.debug(agent, 'turn.finished', fields);
      else logger.warn(agent, 'turn.finished', { ...fields, ...reasonField(reason) });
    },
    sent(part, text) {
      logger.debug(agent, 'call.sent', { correlationId, part, length: text.length, content: text });
    },
    answered(text) {
      logger.debug(agent, 'call.answered', { correlationId, length: text.length, content: text });
    },
    event(event) {
      firstEventMs ??= Date.now() - started;
      resolvedModel ??= modelOf(event);
      tools.read(event);
      const reported = usageOf(event);
      if (reported) count(reported);
    },
    limit(level, resetsAt) {
      logger.warn(agent, 'call.limit', { ...base, level, ...(resetsAt ? { resetsAt } : {}) });
    },
    end({ outcome, exitCode, signal, spawnCode, stderr, reason }) {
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
      if (CALM_OUTCOMES.includes(outcome)) logger.info(agent, 'call.finished', fields);
      else logger.warn(agent, 'call.finished', { ...fields, ...reasonField(reason) });
    },
  };
}
