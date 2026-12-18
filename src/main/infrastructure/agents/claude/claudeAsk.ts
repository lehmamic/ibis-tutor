import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';

import { AGENT_TIME_LIMIT_MS, type AgentReply, type AgentTask } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { whenPathReady } from '../../system/shellPath.ts';
import type { AgentCallOutcome } from '../shared/agentCallLog.ts';
import type { CallEnd } from '../shared/agentFailure.ts';
import {
  endProcess,
  ERROR_CHARS,
  errorEvent,
  failedReply,
  logLimit,
  spawnCodeOf,
  startError,
} from '../shared/agentProcess.ts';
import { grantsScripts } from '../shared/appTools.ts';
import { withScriptsNote } from '../shared/scriptsNote.ts';
import { lineReader } from '../shared/streamLines.ts';
import type { ClaudeEffort } from './ClaudeAgentSetup.ts';
import { accessArgs } from './claudeArgs.ts';
import { startCall } from './ClaudeCallLog.ts';
import { eventReader, isResult, refusalOf } from './claudeEvents.ts';
import { CLAUDE_COMMAND, startFailureText } from './claudeProcess.ts';
import { failureOf } from './failureOf.ts';

export type AskOptions = Omit<AgentTask, 'effort'> & {
  model?: string;
  effort?: ClaudeEffort;
  command?: string;
  logger?: ILogger;
};

const TOO_SLOW = 'Claude hat zu lange gebraucht.';
const CANCELLED = 'Abgebrochen.';
const UNKNOWN_ERROR = 'Unbekannter Fehler';

type ResultEvent = { is_error?: unknown; result?: unknown };

export async function askClaude({
  kind,
  jobId,
  instructions,
  prompt,
  folder,
  access,
  schema,
  model,
  effort,
  timeLimitMs = AGENT_TIME_LIMIT_MS,
  signal,
  onEvent,
  command = CLAUDE_COMMAND,
  logger,
}: AskOptions): Promise<AgentReply> {
  const call = startCall({ kind, jobId, folder, access, model, effort }, logger);
  await whenPathReady();
  return new Promise((resolve) => {
    let child: ChildProcessWithoutNullStreams | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    let settled = false;
    let err = '';
    let plain = '';
    let result: ResultEvent | null = null;
    let refusal: ReturnType<typeof refusalOf> = null;
    const events = onEvent ? eventReader(logLimit(call, onEvent)) : null;
    const reader = lineReader(
      (event) => {
        call.event(event);
        refusal = refusalOf(event) ?? refusal;
        if (isResult(event)) result = event;
        events?.(event);
      },
      (line) => {
        plain = (plain + line + '\n').slice(-ERROR_CHARS);
      },
    );
    const onAbort = () => {
      if (child) endProcess(child);
      fail({ cancelled: true }, CANCELLED);
    };
    const finish = (reply: AgentReply, outcome: AgentCallOutcome, exitCode?: number | null, spawnCode?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      call.end({ outcome, exitCode, stderr: err, spawnCode });
      resolve(reply);
    };
    const fail = (end: CallEnd, error: string, exitCode?: number | null) => {
      const failure = failureOf({ ...end, limited: !!refusal });
      if (!settled) onEvent?.(errorEvent(failure, error, true, refusal?.resetsAt));
      finish(failedReply(failure, error, refusal?.resetsAt), failure, exitCode, spawnCodeOf(end.spawnError));
    };
    const failToStart = (e: unknown) => {
      const spawnError = startError(e, folder);
      fail({ spawnError }, startFailureText(spawnError));
    };

    if (signal?.aborted) return fail({ cancelled: true }, CANCELLED);
    const args = [
      '-p',
      prompt,
      '--output-format',
      'stream-json',
      '--verbose',
      ...(onEvent ? ['--include-partial-messages'] : []),
      ...accessArgs(access, folder, instructions),
      ...(schema ? ['--json-schema', JSON.stringify(schema)] : []),
    ];
    if (model) args.push('--model', model);
    if (effort) args.push('--effort', effort);
    try {
      child = spawn(command, args, { cwd: folder, env: process.env }) as ChildProcessWithoutNullStreams;
    } catch (e) {
      return failToStart(e);
    }
    call.sent('instructions', withScriptsNote(instructions, folder, grantsScripts(access)));
    call.sent('prompt', prompt);
    const running = child;
    // Why: writing to a process that never started must not crash the app.
    running.stdin.on('error', () => {});
    running.stdin.end();
    timer = setTimeout(() => {
      endProcess(running);
      fail({ timedOut: true }, TOO_SLOW);
    }, timeLimitMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    running.stdout.on('data', (d) => reader.push(d));
    running.stderr.on('data', (d) => {
      err += d;
    });
    running.on('error', failToStart);
    running.on('close', (code) => {
      reader.end();
      const answer: ResultEvent | null = result;
      if (answer && !settled) call.answered(String(answer.result || ''));
      if (answer && !answer.is_error && code === 0) {
        if (!settled) onEvent?.({ type: 'done', ended: true });
        return finish({ ok: true, text: String(answer.result || '') }, 'ok', code);
      }
      const message = String(answer?.result || err || plain.trim() || UNKNOWN_ERROR);
      fail({ message: `${message}\n${err}` }, message, code);
    });
  });
}
