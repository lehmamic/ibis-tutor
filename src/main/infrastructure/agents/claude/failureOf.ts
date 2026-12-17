import type { AgentErrorKind, AgentSetupProblem } from '../../../application/abstractions/IAgent.ts';

export type CallEnd = {
  cancelled?: boolean;
  timedOut?: boolean;
  spawnError?: { code?: string } | true;
  message?: string;
};

export type CallFailure = AgentErrorKind | AgentSetupProblem;

const LOGIN_PROBLEM = /not logged in|please run \/login|invalid api key|oauth token[^\n]*expired|authentication_error/i;

export function failureOf(end: CallEnd): CallFailure {
  if (end.cancelled) return 'cancelled';
  if (end.timedOut) return 'timeout';
  if (end.spawnError) return end.spawnError === true || end.spawnError.code === 'ENOENT' ? 'notFound' : 'failed';
  if (end.message && LOGIN_PROBLEM.test(end.message)) return 'notLoggedIn';
  return 'failed';
}
