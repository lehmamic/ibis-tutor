import type {
  AgentAccess,
  AgentEvent,
  AgentSession,
  ConversationKind,
} from '../../../application/abstractions/IAgent.ts';
import { startAgentCall } from '../shared/agentCallLog.ts';
import { endProcess, errorEvent, FORCE_KILL_AFTER_MS, logLimit } from '../shared/agentProcess.ts';
import type { AgyEffort } from './agyArgs.ts';
import { ANTIGRAVITY } from './agyCall.ts';
import { agyFailure } from './agyFailure.ts';
import { type AgyProblem, type AgyRuntime, startAgy } from './agyRun.ts';

export type AgyConversation = {
  kind: ConversationKind;
  kidId: string;
  instructions: string;
  folder: string;
  access: AgentAccess;
  model?: string;
  effort?: AgyEffort;
  onEvent: (event: AgentEvent) => void;
};

const TOO_SLOW = 'Antigravity hat zu lange gebraucht.';
const STOPPED = 'Antigravity hat aufgehört.';
const DEAD: AgentSession = { send: () => {}, cancel: () => {}, close: () => {} };

export function converseWithAgy(job: AgyConversation, runtime: AgyRuntime): AgentSession {
  const { kind, kidId, folder, access, model, effort } = job;
  const call = startAgentCall(ANTIGRAVITY, { kind, kidId, folder, access, model, effort }, runtime.logger);
  const onEvent = logLimit(call, job.onEvent);
  let stopped = false;
  let turnOpen = false;
  let stoppedByUs = false;
  let answer = '';
  let turnStarted = Date.now();
  let quiet: ReturnType<typeof setTimeout> | undefined = undefined;
  const exit = (event: AgentEvent) => {
    if (stopped) return;
    stopped = true;
    onEvent(event);
  };
  const problem = ({ failure, message, spawnCode }: AgyProblem) => {
    call.end({ outcome: failure, spawnCode, reason: message });
    exit(errorEvent(failure, message, true));
  };
  const child = startAgy(job, runtime, call, {
    onEvent: (event) => {
      if (event.type === 'text') answer += event.text;
      if (!stopped) onEvent(event);
    },
    onResult: (result) => {
      clearTimeout(quiet);
      turnOpen = false;
      if (stopped) return;
      call.answered(result.ok ? answer : result.error);
      answer = '';
      call.turn(result.ok, Date.now() - turnStarted, result.ok ? undefined : result.error);
      onEvent(
        result.ok
          ? { type: 'done', ended: false }
          : errorEvent(agyFailure({ message: result.error }), result.error, false),
      );
    },
    onProblem: problem,
    onExit: ({ code, signal, stderr, output }) => {
      clearTimeout(quiet);
      const failed = !stoppedByUs && (code !== 0 || signal !== null);
      const reason = stderr.trim() || output || STOPPED;
      const failure = agyFailure({ message: reason });
      call.end({ outcome: failed ? failure : 'ok', exitCode: code, signal: signal ?? undefined, stderr, reason });
      exit(failed ? errorEvent(failure, reason, true) : { type: 'done', ended: true });
    },
  });
  if ('failure' in child) {
    queueMicrotask(() => problem(child));
    return DEAD;
  }
  // Why: without capacity at Google agy waits a minute or more between its tries and says nothing to the child.
  const watch = () => {
    clearTimeout(quiet);
    if (!turnOpen) return;
    quiet = setTimeout(() => {
      endProcess(child);
      problem({ failure: 'timeout', message: TOO_SLOW });
    }, runtime.quietLimitMs);
  };
  child.stdout.on('data', watch);
  const stopByUs = (): boolean => {
    if (stopped) return false;
    stopped = true;
    stoppedByUs = true;
    clearTimeout(quiet);
    turnOpen = false;
    return true;
  };
  return {
    send(text) {
      if (stopped) return;
      turnStarted = Date.now();
      turnOpen = true;
      call.sent('prompt', text);
      watch();
      child.stdin.write(JSON.stringify({ event: 'user', message: { role: 'user', content: text } }) + '\n');
    },
    cancel() {
      if (stopByUs()) endProcess(child);
    },
    close() {
      if (!stopByUs()) return;
      child.stdin.end();
      setTimeout(() => endProcess(child), FORCE_KILL_AFTER_MS).unref();
    },
  };
}
