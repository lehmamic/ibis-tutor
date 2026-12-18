import type { ChildProcess } from 'node:child_process';

import { AGENT_TIME_LIMIT_MS, type AgentReply, type AgentTask } from '../../../application/abstractions/IAgent.ts';
import { whenPathReady } from '../../system/shellPath.ts';
import { type CallFinish, startAgentCall } from '../shared/agentCallLog.ts';
import { endProcess, errorEvent, failedReply, logLimit } from '../shared/agentProcess.ts';
import type { AgyEffort } from './agyArgs.ts';
import { ANTIGRAVITY } from './agyCall.ts';
import type { AgyResult } from './agyEvents.ts';
import { agyFailure } from './agyFailure.ts';
import { type AgyProblem, type AgyRuntime, startAgy } from './agyRun.ts';

export type AgyTask = Omit<AgentTask, 'effort'> & { model?: string; effort?: AgyEffort };

const TOO_SLOW = 'Antigravity hat zu lange gebraucht.';
const CANCELLED = 'Abgebrochen.';
const UNKNOWN_ERROR = 'Unbekannter Fehler';
const NO_JSON = 'Antigravity hat keine Antwort im verlangten Format gegeben.';

function replyOf(result: AgyResult, lastText: string, schema: object | undefined): AgentReply {
  if (!result.ok) return failedReply(agyFailure({ message: result.error }), result.error);
  if (!schema) return { ok: true, text: lastText };
  return result.structured === undefined
    ? failedReply('failed', NO_JSON)
    : { ok: true, text: JSON.stringify(result.structured) };
}

export async function askAgy(task: AgyTask, runtime: AgyRuntime): Promise<AgentReply> {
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
  const call = startAgentCall(ANTIGRAVITY, { kind, jobId, folder, access, model, effort }, runtime.logger);
  await whenPathReady();
  return new Promise((resolve) => {
    let child: ChildProcess | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    let settled = false;
    let reply: AgentReply | undefined;
    const settle = (answer: AgentReply, finish: CallFinish) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      call.end(finish);
      resolve(answer);
    };
    const fail = ({ failure, message, spawnCode }: AgyProblem, exit: Partial<CallFinish> = {}) => {
      if (settled) return;
      onEvent(errorEvent(failure, message, true));
      settle(failedReply(failure, message), { ...exit, outcome: failure, spawnCode, reason: message });
    };
    const stop = (failure: 'cancelled' | 'timeout', message: string) => {
      if (child) endProcess(child);
      fail({ failure, message });
    };
    const cancel = () => stop('cancelled', CANCELLED);

    if (signal?.aborted) return cancel();
    const limited = logLimit(call, onEvent);
    const started = startAgy(task, runtime, call, {
      onEvent: (event) => {
        if (!settled) limited(event);
      },
      onResult: (result, lastText) => {
        reply = replyOf(result, lastText, schema);
        if (!settled) call.answered(reply.ok ? reply.text : reply.error);
      },
      onProblem: fail,
      onExit: ({ code, signal: endedBy, stderr, output }) => {
        const exit = { exitCode: code, signal: endedBy ?? undefined, stderr };
        if (reply?.ok && code === 0) {
          if (!settled) onEvent({ type: 'done', ended: true });
          return settle(reply, { ...exit, outcome: 'ok' });
        }
        const message = (reply && !reply.ok && reply.error) || stderr.trim() || output || UNKNOWN_ERROR;
        fail({ failure: agyFailure({ message: `${message}\n${stderr}` }), message }, exit);
      },
    });
    if ('failure' in started) return fail(started);
    child = started;
    started.stdin.end();
    timer = setTimeout(() => stop('timeout', TOO_SLOW), timeLimitMs);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}
