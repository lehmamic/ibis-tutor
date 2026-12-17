import { type ChildProcess, type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

import type { ClaudeAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeEffort, ClaudeTask } from '../../application/abstractions/IClaudeRunner.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { MathPython } from '../setup/tools.ts';
import { activityReader } from './claudeActivity.ts';
import { startCall } from './ClaudeCallLog.ts';
import { type CallEnd, failureOf } from './failureOf.ts';
import { mathShell } from './mathShell.ts';
import { pluginDir, scriptSkills } from './plugin.ts';
import { lineReader } from './streamLines.ts';

let mathPython: MathPython | null = null;
export function setMathPython(python: MathPython | null): void {
  mathPython = python;
}

const ignore = (): void => {};
let pathReady: Promise<void> = Promise.resolve();
export function setPathReady(ready: Promise<unknown>): void {
  pathReady = ready.then(ignore, ignore);
}

export function whenPathReady(): Promise<void> {
  return pathReady;
}

export const WEB_TOOLS = ['WebSearch', 'WebFetch'];
const FILE_TOOLS = ['Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Glob', 'Grep', 'LS', 'Bash'];

export const WEB_WITH_FILES = 'A call with web tools must not reach files or a shell.';
export const FILE_TOOLS_ALLOWED =
  'File tools are never pre-allowed; a call reads only its folder and its --add-dir folders.';

const toolName = (rule: string) => rule.replace(/\(.*$/, '');
const isFileTool = (rule: string) => FILE_TOOLS.includes(toolName(rule));

const preAllowed = (tools: string[]): string[] => tools.filter((t) => !isFileTool(t));

// Why: headless Claude Code reads any path with a pre-allowed Read; a Read only in --tools is limited to the working
// folder and the --add-dir folders, so a prepared material file cannot make a job read other folders.
function guardFiles(allowed: string[]): void {
  if (allowed.some(isFileTool)) throw new Error(FILE_TOOLS_ALLOWED);
}

// Why a throw and not a quiet fix: a page can tell Claude anything, so a call that reads the web must never be able
// to read the kid's files or run a script, also not after a later change.
function guardWeb(tools: string[], allowed: string[]): boolean {
  const web = tools.some((t) => WEB_TOOLS.includes(t));
  if (web && [...tools, ...allowed].some((t) => isFileTool(t) || t.startsWith('mcp__')))
    throw new Error(WEB_WITH_FILES);
  return web;
}

export function commonArgs(
  tools: string[],
  allowed: string[],
  folder: string,
  instructions: string,
  python: MathPython | null = mathPython,
): string[] {
  const plugin = pluginDir();
  const web = guardWeb(tools, allowed);
  guardFiles(allowed);
  let shell = tools.includes('Skill') && !web ? mathShell(python, scriptSkills(), plugin, folder) : null;
  // Why: without a scratch folder (disk full …) the job runs without the scripts instead of failing.
  if (shell)
    try {
      mkdirSync(shell.scratch, { recursive: true });
    } catch {
      shell = null;
    }
  const allTools = [...tools, ...(shell?.tools ?? [])];
  const allAllowed = [...allowed, ...(shell?.allowed ?? [])];
  return [
    '--system-prompt',
    shell ? `${instructions}\n\n${shell.note}` : instructions,
    '--tools',
    allTools.join(','),
    ...(allAllowed.length ? ['--allowedTools', allAllowed.join(',')] : []),
    '--no-session-persistence',
    '--strict-mcp-config',
    // Why: a kid's session must not see the parents' own skills, plugins, hooks, MCP servers or CLAUDE.md.
    '--setting-sources',
    'project',
    '--settings',
    JSON.stringify({ disableAllHooks: true, ...(shell ? { sandbox: shell.sandbox, env: shell.env } : {}) }),
    ...(plugin ? ['--plugin-dir', plugin, '--add-dir', plugin] : []),
    ...(shell ? ['--add-dir', shell.scratch] : []),
  ];
}

export type AskOptions = ClaudeTask & { model?: string; command?: string; logger?: ILogger };

export const TIME_LIMIT_MS = 120_000;
export const FORCE_KILL_AFTER_MS = 3_000;
const ERROR_CHARS = 300;
const NOT_INSTALLED = 'Claude Code ist nicht installiert.';
const NOT_STARTING = 'Claude Code startet nicht.';
const TOO_SLOW = 'Claude hat zu lange gebraucht.';
const CANCELLED = 'Abgebrochen.';

// Why the second signal: claude may ignore SIGTERM while it waits on the network, and the call must end for sure.
export function endProcess(child: ChildProcess): void {
  child.kill('SIGTERM');
  const force = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, FORCE_KILL_AFTER_MS);
  force.unref?.();
}

type SpawnError = CallEnd['spawnError'];

// Why: Node also reports ENOENT when the working folder is missing, which must not read as «not installed».
const startError = (e: unknown, folder: string): SpawnError => {
  const code = e && typeof e === 'object' && 'code' in e ? String(e.code) : undefined;
  if (code === 'ENOENT' && !existsSync(folder)) return { code: 'folderMissing' };
  return code ? { code } : true;
};

const spawnCodeOf = (spawnError: SpawnError): string | undefined =>
  spawnError && spawnError !== true ? spawnError.code : undefined;

const startFailureText = (spawnError: SpawnError): string =>
  failureOf({ spawnError }) === 'notFound' ? NOT_INSTALLED : NOT_STARTING;

export async function askClaude({
  kind,
  instructions,
  prompt,
  folder,
  tools = [],
  model,
  effort,
  timeLimitMs = TIME_LIMIT_MS,
  signal,
  onActivity,
  mcp,
  command = 'claude',
  logger,
}: AskOptions): Promise<ClaudeAnswer> {
  const call = startCall(kind, { model, effort }, logger);
  await whenPathReady();
  return new Promise((resolve) => {
    let child: ChildProcessWithoutNullStreams | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    let settled = false;
    let err = '';
    let plain = '';
    let result: ResultEvent | null = null;
    const activity = onActivity ? activityReader(onActivity) : null;
    const reader = lineReader(
      (event) => {
        call.event(event);
        if (isResult(event)) result = event;
        else activity?.(event);
      },
      (line) => {
        plain = (plain + line + '\n').slice(-ERROR_CHARS);
      },
    );
    const onAbort = () => {
      if (child) endProcess(child);
      fail({ cancelled: true }, CANCELLED);
    };
    const finish = (answer: ClaudeAnswer, exitCode?: number | null, spawnCode?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      call.end({ outcome: answer.ok ? 'ok' : answer.reason, exitCode, stderr: err, spawnCode });
      resolve(answer);
    };
    const fail = (end: CallEnd, error: string, exitCode?: number | null) =>
      finish(
        { ok: false, reason: failureOf(end), error: error.slice(0, ERROR_CHARS) },
        exitCode,
        spawnCodeOf(end.spawnError),
      );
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
      ...(onActivity ? ['--include-partial-messages'] : []),
      ...commonArgs(tools, [...preAllowed(tools), ...(mcp?.tools ?? [])], folder, instructions),
      ...(mcp ? ['--mcp-config', JSON.stringify(mcp.config)] : []),
    ];
    if (model) args.push('--model', model);
    if (effort) args.push('--effort', effort);
    try {
      child = spawn(command, args, { cwd: folder, env: process.env }) as ChildProcessWithoutNullStreams;
    } catch (e) {
      return failToStart(e);
    }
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
      if (answer && !answer.is_error && code === 0)
        return finish({ ok: true, text: String(answer.result || '') }, code);
      const message = String(answer?.result || err || plain.trim() || 'Unbekannter Fehler');
      fail({ message: `${message}\n${err}` }, message, code);
    });
  });
}

type ResultEvent = { is_error?: unknown; result?: unknown };

const isResult = (event: Record<string, unknown>): boolean =>
  event.type === 'result' || (event.type === undefined && 'is_error' in event);

export type ConversationJob = {
  kind: 'talk' | 'practice';
  instructions: string;
  folder: string;
  tools: string[];
  allowed: string[];
  mcpConfig: object;
  model?: string;
  effort?: ClaudeEffort;
  onTurnEnd: (ok: boolean, error?: string) => void;
  onExit: (error?: string) => void;
};

export type Conversation = { send: (text: string) => void; stop: () => void };

export function startConversation(job: ConversationJob, logger?: ILogger): Conversation {
  const args = [
    '-p',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    ...commonArgs(job.tools, job.allowed, job.folder, job.instructions),
    '--mcp-config',
    JSON.stringify(job.mcpConfig),
  ];
  if (job.model) args.push('--model', job.model);
  if (job.effort) args.push('--effort', job.effort);
  const call = startCall(job.kind, { model: job.model, effort: job.effort }, logger);
  let child: ChildProcessWithoutNullStreams | null = null;
  let stopped = false,
    stoppedByUs = false,
    errors = '',
    turnStarted = Date.now();
  const reader = lineReader((event) => {
    if (event.type !== 'result') return;
    call.turn(!event.is_error, Date.now() - turnStarted);
    job.onTurnEnd(!event.is_error, event.is_error ? String(event.result || 'Fehler').slice(0, ERROR_CHARS) : undefined);
  });
  const exit = (error?: string) => {
    if (stopped) return;
    stopped = true;
    job.onExit(error);
  };
  const endWithStartError = (e: unknown) => {
    const spawnError = startError(e, job.folder);
    call.end({ outcome: failureOf({ spawnError }), stderr: errors, spawnCode: spawnCodeOf(spawnError) });
    return startFailureText(spawnError);
  };
  try {
    child = spawn('claude', args, { cwd: job.folder, env: process.env }) as ChildProcessWithoutNullStreams;
  } catch (e) {
    const error = endWithStartError(e);
    queueMicrotask(() => exit(error));
    return { send: () => {}, stop: () => {} };
  }
  child.stdout.on('data', (chunk) => reader.push(chunk));
  child.stderr.on('data', (d) => {
    errors = (errors + d).slice(-2000);
  });
  child.on('error', (e) => exit(endWithStartError(e)));
  child.on('close', (code, closeSignal) => {
    const failed = !stoppedByUs && (code !== 0 || closeSignal !== null);
    call.end({
      outcome: failed ? failureOf({ message: errors }) : 'ok',
      exitCode: code,
      signal: closeSignal ?? undefined,
      stderr: errors,
    });
    exit(failed ? (errors.trim() || 'Claude hat aufgehört.').slice(0, ERROR_CHARS) : undefined);
  });
  // Why: writing after the process ended must not crash the app.
  child.stdin.on('error', () => {});
  return {
    send(text) {
      if (stopped || !child) return;
      turnStarted = Date.now();
      child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    },
    stop() {
      if (!child || stopped) return;
      stopped = true;
      stoppedByUs = true;
      child.stdin.end();
      const c = child;
      setTimeout(() => c.kill(), 3000);
    },
  };
}

// Why: Claude sometimes writes a sentence before the JSON object.
export function jsonFromText(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{'),
    b = text.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(text.slice(a, b + 1));
  } catch {
    return null;
  }
}
