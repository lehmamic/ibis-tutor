import type { ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';

import type {
  AgentErrorKind,
  AgentEvent,
  AgentReply,
  AgentSetupProblem,
} from '../../../application/abstractions/IAgent.ts';
import type { ClaudeCall } from './ClaudeCallLog.ts';
import { type CallEnd, type CallFailure, failureOf } from './failureOf.ts';

export const CLAUDE_COMMAND = 'claude';
export const FORCE_KILL_AFTER_MS = 3_000;
export const ERROR_CHARS = 300;
const NOT_INSTALLED = 'Claude Code ist nicht installiert.';
const NOT_STARTING = 'Claude Code startet nicht.';

// Why the second signal: claude may ignore SIGTERM while it waits on the network, and the call must end for sure.
export function endProcess(child: ChildProcess): void {
  child.kill('SIGTERM');
  const force = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, FORCE_KILL_AFTER_MS);
  force.unref?.();
}

export type SpawnError = CallEnd['spawnError'];

// Why: Node also reports ENOENT when the working folder is missing, which must not read as «not installed».
export const startError = (e: unknown, folder: string): SpawnError => {
  const code = e && typeof e === 'object' && 'code' in e ? String(e.code) : undefined;
  if (code === 'ENOENT' && !existsSync(folder)) return { code: 'folderMissing' };
  return code ? { code } : true;
};

export const spawnCodeOf = (spawnError: SpawnError): string | undefined =>
  spawnError && spawnError !== true ? spawnError.code : undefined;

export const startFailureText = (spawnError: SpawnError): string =>
  failureOf({ spawnError }) === 'notFound' ? NOT_INSTALLED : NOT_STARTING;

const SETUP_PROBLEMS: readonly CallFailure[] = ['notFound', 'notLoggedIn'];

export const errorOf = (failure: CallFailure): { kind: AgentErrorKind; setup?: AgentSetupProblem } =>
  SETUP_PROBLEMS.includes(failure)
    ? { kind: 'failed', setup: failure as AgentSetupProblem }
    : { kind: failure as AgentErrorKind };

export const failedReply = (failure: CallFailure, error: string): AgentReply => ({
  ok: false,
  ...errorOf(failure),
  error: error.slice(0, ERROR_CHARS),
});

export const errorEvent = (failure: CallFailure, message: string, ended: boolean): AgentEvent => ({
  type: 'error',
  ...errorOf(failure),
  message: message.slice(0, ERROR_CHARS),
  ended,
});

export const logLimit =
  (call: ClaudeCall, onEvent: (event: AgentEvent) => void) =>
  (event: AgentEvent): void => {
    if (event.type === 'limit') call.limit(event.level, event.resetsAt);
    onEvent(event);
  };
