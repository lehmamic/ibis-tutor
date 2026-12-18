import type {
  AgentAccess,
  AgentEvent,
  AgentSession,
  ConversationKind,
} from '../../../application/abstractions/IAgent.ts';
import { startAgentCall } from '../shared/agentCallLog.ts';
import { endProcess, errorEvent, logLimit } from '../shared/agentProcess.ts';
import { CODEX, type CodexEffort } from './codexCall.ts';
import { codexFailure } from './codexFailure.ts';
import { type CodexRuntime, type CodexSession, startCodex } from './codexRun.ts';
import type { CodexProblem } from './codexServer.ts';

export type CodexConversation = {
  kind: ConversationKind;
  kidId: string;
  instructions: string;
  folder: string;
  access: AgentAccess;
  model?: string;
  effort?: CodexEffort;
  onEvent: (event: AgentEvent) => void;
};

const TOO_SLOW = 'Codex hat zu lange gebraucht.';
const STOPPED = 'Codex hat aufgehört.';
const DEAD: AgentSession = { send: () => {}, cancel: () => {}, close: () => {} };

export function converseWithCodex(job: CodexConversation, runtime: CodexRuntime): AgentSession {
  const { kind, kidId, folder, access, model, effort } = job;
  const call = startAgentCall(CODEX, { kind, kidId, folder, access, model, effort }, runtime.logger);
  const onEvent = logLimit(call, job.onEvent);
  const waiting: string[] = [];
  let stopped = false;
  let stoppedByUs = false;
  let turnOpen = false;
  let turnStarted = Date.now();
  let answer = '';
  let quiet: ReturnType<typeof setTimeout> | undefined = undefined;
  let session: CodexSession | null = null;

  const exit = (event: AgentEvent) => {
    if (stopped) return;
    stopped = true;
    onEvent(event);
  };
  const problem = ({ failure, message, spawnCode }: CodexProblem) => {
    clearTimeout(quiet);
    call.end({ outcome: failure, spawnCode, reason: message });
    exit(errorEvent(failure, message, true));
  };

  const started = startCodex(job, runtime, call, {
    onEvent: (event) => {
      if (event.type === 'text') answer += event.text;
      if (!stopped) onEvent(event);
    },
    onResult: (result) => {
      turnOpen = false;
      if (stopped) return;
      call.answered(result.ok ? answer : result.error);
      answer = '';
      call.turn(result.ok, Date.now() - turnStarted, result.ok ? undefined : result.error);
      onEvent(
        result.ok ? { type: 'done', ended: false } : errorEvent(result.failure, result.error, false, result.resetsAt),
      );
      nextTurn();
    },
    onActivity: () => watch(),
    onProblem: problem,
    onExit: ({ code, signal, stderr, output }) => {
      clearTimeout(quiet);
      const reason = stderr.trim() || output || STOPPED;
      const failure = codexFailure({ message: reason });
      const finish = { exitCode: code, signal: signal ?? undefined, stderr, reason };
      call.end({ outcome: stoppedByUs ? 'ok' : failure, ...finish });
      exit(errorEvent(failure, reason, true));
    },
  });
  if ('failure' in started) {
    queueMicrotask(() => problem(started));
    return DEAD;
  }
  session = started;

  // Why not while a tool runs: the app works then and not Codex, and a long check is no sign of a stuck turn.
  function watch(): void {
    clearTimeout(quiet);
    if (stopped || !turnOpen || session?.toolRunning()) return;
    quiet = setTimeout(() => {
      if (session) endProcess(session.child);
      problem({ failure: 'timeout', message: TOO_SLOW });
    }, runtime.quietLimitMs);
  }

  // Why one turn after the other: a text sent into an open turn would steer it, and two texts would get one end.
  function nextTurn(): void {
    if (stopped || turnOpen) return;
    const text = waiting.shift();
    if (text === undefined) return;
    turnOpen = true;
    turnStarted = Date.now();
    watch();
    session?.turn(text);
  }

  const stopByUs = (): boolean => {
    if (stopped) return false;
    stopped = true;
    stoppedByUs = true;
    clearTimeout(quiet);
    return true;
  };
  return {
    send(text) {
      if (stopped) return;
      call.sent('prompt', text);
      waiting.push(text);
      nextTurn();
    },
    cancel() {
      if (stopByUs()) endProcess(started.child);
    },
    close() {
      if (stopByUs()) started.close();
    },
  };
}
