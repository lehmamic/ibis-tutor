import { AGENT_TIME_LIMIT_MS, type AgentReply, type AgentTask } from '../../../application/abstractions/IAgent.ts';
import { whenPathReady } from '../../system/shellPath.ts';
import { type CallFinish, startAgentCall } from '../shared/agentCallLog.ts';
import { endProcess, errorEvent, failedReply, logLimit } from '../shared/agentProcess.ts';
import { CODEX, type CodexEffort } from './codexCall.ts';
import type { CodexResult } from './codexEvents.ts';
import { codexFailure } from './codexFailure.ts';
import { type CodexRuntime, type CodexSession, startCodex } from './codexRun.ts';
import type { CodexProblem } from './codexServer.ts';

export type CodexTask = Omit<AgentTask, 'effort'> & { model?: string; effort?: CodexEffort };

type Failed = CodexProblem & { resetsAt?: string };

const TOO_SLOW = 'Codex hat zu lange gebraucht.';
const CANCELLED = 'Abgebrochen.';
const UNKNOWN_ERROR = 'Unbekannter Fehler';
const NO_JSON = 'Codex hat keine Antwort im verlangten Format gegeben.';

const isJson = (text: string): boolean => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

function answerOf(result: CodexResult, text: string, schema: object | undefined): { text: string } | Failed {
  if (!result.ok) return { failure: result.failure, message: result.error, resetsAt: result.resetsAt };
  return schema && !isJson(text) ? { failure: 'failed', message: NO_JSON } : { text };
}

export async function askCodex(task: CodexTask, runtime: CodexRuntime): Promise<AgentReply> {
  const {
    kind,
    jobId,
    folder,
    access,
    schema,
    model,
    effort,
    signal,
    onEvent = () => {},
    timeLimitMs = AGENT_TIME_LIMIT_MS,
  } = task;
  const call = startAgentCall(CODEX, { kind, jobId, folder, access, model, effort }, runtime.logger);
  await whenPathReady();
  return new Promise((resolve) => {
    let session: CodexSession | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    let settled = false;
    const settle = (reply: AgentReply, finish: CallFinish) => {
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      call.end(finish);
      resolve(reply);
    };
    const fail = ({ failure, message, spawnCode, resetsAt }: Failed, exit: Partial<CallFinish> = {}) => {
      if (settled) return;
      onEvent(errorEvent(failure, message, true, resetsAt));
      settle(failedReply(failure, message, resetsAt), { ...exit, outcome: failure, spawnCode, reason: message });
    };
    const stop = (failure: 'cancelled' | 'timeout', message: string) => {
      if (session) endProcess(session.child);
      fail({ failure, message });
    };
    const cancel = () => stop('cancelled', CANCELLED);

    if (signal?.aborted) return cancel();
    const limited = logLimit(call, onEvent);
    const started = startCodex(task, runtime, call, {
      onEvent: (event) => {
        if (!settled) limited(event);
      },
      onResult: (result, lastText) => {
        if (settled) return;
        session?.close();
        const answer = answerOf(result, lastText, schema);
        call.answered('text' in answer ? answer.text : answer.message);
        if (!('text' in answer)) return fail(answer);
        onEvent({ type: 'done', ended: true });
        settle({ ok: true, text: answer.text }, { outcome: 'ok' });
      },
      onProblem: fail,
      onExit: ({ code, signal: endedBy, stderr, output }) => {
        const message = stderr.trim() || output || UNKNOWN_ERROR;
        fail({ failure: codexFailure({ message }), message }, { exitCode: code, signal: endedBy ?? undefined, stderr });
      },
    });
    if ('failure' in started) return fail(started);
    session = started;
    call.sent('prompt', task.prompt);
    started.turn(task.prompt);
    timer = setTimeout(() => stop('timeout', TOO_SLOW), timeLimitMs);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}
