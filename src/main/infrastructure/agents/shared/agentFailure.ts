import type { AgentErrorKind, AgentSetupProblem } from '../../../application/abstractions/IAgent.ts';

export type CallEnd = {
  cancelled?: boolean;
  timedOut?: boolean;
  spawnError?: { code?: string } | true;
  message?: string;
  limited?: boolean;
};

export type FailureTexts = { login: RegExp; limit: RegExp };

export type CallFailure = AgentErrorKind | AgentSetupProblem;

export function agentFailure(end: CallEnd, { login, limit }: FailureTexts): CallFailure {
  if (end.cancelled) return 'cancelled';
  if (end.timedOut) return 'timeout';
  if (end.spawnError) return end.spawnError === true || end.spawnError.code === 'ENOENT' ? 'notFound' : 'failed';
  if (end.message && login.test(end.message)) return 'notLoggedIn';
  if (end.limited || (end.message && limit.test(end.message))) return 'exhausted';
  return 'failed';
}
