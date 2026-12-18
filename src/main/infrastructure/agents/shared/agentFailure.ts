import type { AgentErrorKind, AgentSetupProblem } from '../../../application/abstractions/IAgent.ts';

export type CallEnd = {
  cancelled?: boolean;
  timedOut?: boolean;
  spawnError?: { code?: string } | true;
  message?: string;
};

export type CallFailure = AgentErrorKind | AgentSetupProblem;

export function agentFailure(end: CallEnd, loginProblem: RegExp): CallFailure {
  if (end.cancelled) return 'cancelled';
  if (end.timedOut) return 'timeout';
  if (end.spawnError) return end.spawnError === true || end.spawnError.code === 'ENOENT' ? 'notFound' : 'failed';
  if (end.message && loginProblem.test(end.message)) return 'notLoggedIn';
  return 'failed';
}
