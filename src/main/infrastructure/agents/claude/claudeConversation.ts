import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';

import type { AgentAccess, AgentEvent, AgentSession } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import {
  endProcess,
  errorEvent,
  FORCE_KILL_AFTER_MS,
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
import { eventReader, isResult, refusalOf, textOf } from './claudeEvents.ts';
import { CLAUDE_COMMAND, startFailureText } from './claudeProcess.ts';
import { failureOf } from './failureOf.ts';

export type ConversationOptions = {
  kind: 'talk' | 'practice';
  kidId: string;
  instructions: string;
  folder: string;
  access: AgentAccess;
  model?: string;
  effort?: ClaudeEffort;
  onEvent: (event: AgentEvent) => void;
  command?: string;
  logger?: ILogger;
};

const STDERR_KEPT_CHARS = 2000;
const TURN_FAILED = 'Fehler';
const STOPPED = 'Claude hat aufgehört.';

export function startConversation(options: ConversationOptions): AgentSession {
  const { kind, kidId, instructions, folder, access, model, effort, logger } = options;
  const args = [
    '-p',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    ...accessArgs(access, folder, instructions),
  ];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  const call = startCall({ kind, kidId, folder, access, model, effort }, logger);
  const onEvent = logLimit(call, options.onEvent);
  const events = eventReader(onEvent);
  let child: ChildProcessWithoutNullStreams;
  let stopped = false,
    stoppedByUs = false,
    errors = '',
    answer = '',
    turnStarted = Date.now();
  let refusal: ReturnType<typeof refusalOf> = null;
  const failed = (message: string, ended: boolean) => {
    const failure = failureOf({ message, limited: !!refusal });
    return {
      failure,
      event: errorEvent(failure, message || (ended ? STOPPED : TURN_FAILED), ended, refusal?.resetsAt),
    };
  };
  const reader = lineReader((event) => {
    call.event(event);
    refusal = refusalOf(event) ?? refusal;
    events(event);
    if (event.type === 'assistant') answer += textOf(event);
    if (!isResult(event)) return;
    const ok = !event.is_error;
    call.answered(answer || String(event.result || ''));
    answer = '';
    const error = ok ? '' : String(event.result || '');
    call.turn(ok, Date.now() - turnStarted, error);
    if (ok) refusal = null;
    onEvent(ok ? { type: 'done', ended: false } : failed(error, false).event);
  });
  const exit = (event: AgentEvent) => {
    if (stopped) return;
    stopped = true;
    onEvent(event);
  };
  const endWithStartError = (e: unknown): AgentEvent => {
    const spawnError = startError(e, folder);
    const failure = failureOf({ spawnError });
    const reason = startFailureText(spawnError);
    call.end({ outcome: failure, stderr: errors, spawnCode: spawnCodeOf(spawnError), reason });
    return errorEvent(failure, reason, true);
  };
  try {
    child = spawn(options.command ?? CLAUDE_COMMAND, args, {
      cwd: folder,
      env: process.env,
    }) as ChildProcessWithoutNullStreams;
  } catch (e) {
    const event = endWithStartError(e);
    queueMicrotask(() => exit(event));
    return { send: () => {}, cancel: () => {}, close: () => {} };
  }
  call.sent('instructions', withScriptsNote(instructions, folder, grantsScripts(access)));
  child.stdout.on('data', (chunk) => reader.push(chunk));
  child.stderr.on('data', (d) => {
    errors = (errors + d).slice(-STDERR_KEPT_CHARS);
  });
  child.on('error', (e) => exit(endWithStartError(e)));
  child.on('close', (code, closeSignal) => {
    const broken = !stoppedByUs && (code !== 0 || closeSignal !== null);
    const { failure, event } = failed(errors.trim(), true);
    call.end({
      outcome: broken ? failure : 'ok',
      exitCode: code,
      signal: closeSignal ?? undefined,
      stderr: errors,
      reason: errors.trim() || STOPPED,
    });
    exit(broken ? event : { type: 'done', ended: true });
  });
  // Why: writing after the process ended must not crash the app.
  child.stdin.on('error', () => {});
  const running = child;
  const stopByUs = (): boolean => {
    if (stopped) return false;
    stopped = true;
    stoppedByUs = true;
    return true;
  };
  return {
    send(text) {
      if (stopped) return;
      turnStarted = Date.now();
      refusal = null;
      call.sent('prompt', text);
      running.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    },
    cancel() {
      if (stopByUs()) endProcess(running);
    },
    close() {
      if (!stopByUs()) return;
      running.stdin.end();
      setTimeout(() => running.kill(), FORCE_KILL_AFTER_MS);
    },
  };
}
