import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { AGENT_TIME_LIMIT_MS, type AgentAccess, type AgentEvent } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { realPath } from '../../skills/scratch.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import type { AgentCall } from '../shared/agentCallLog.ts';
import type { CallFailure } from '../shared/agentFailure.ts';
import { ERROR_CHARS, spawnCodeOf, type SpawnError, startError } from '../shared/agentProcess.ts';
import { lineReader } from '../shared/streamLines.ts';
import { skillStoreDir } from '../skillStore.ts';
import { agyArgs, type AgyEffort, withNotes } from './agyArgs.ts';
import { openEpisode, removeEpisode, sweepEpisodes } from './agyEpisode.ts';
import { agyEventReader, type AgyResult } from './agyEvents.ts';
import { agyFailure, redact } from './agyFailure.ts';
import { type AgyProgram, findAgy } from './agyProgram.ts';
import { type Confine, sandboxFor } from './agySandbox.ts';
import { antigravityHome, LOGIN_TOKEN } from './antigravityHome.ts';
import { loginGuard } from './loginGuard.ts';

export type AgyRuntime = {
  program: () => AgyProgram | null;
  confine: Confine | null;
  loginHome: string;
  tmp: string;
  quietLimitMs: number;
  logger: ILogger;
};

export const agyRuntime = (given: Partial<AgyRuntime> = {}): AgyRuntime => ({
  program: findAgy,
  confine: sandboxFor(),
  loginHome: antigravityHome(),
  tmp: os.tmpdir(),
  quietLimitMs: AGENT_TIME_LIMIT_MS,
  logger: appLogger,
  ...given,
});

export type AgyOrder = {
  instructions: string;
  folder: string;
  access?: AgentAccess;
  schema?: object;
  prompt?: string;
  model?: string;
  effort?: AgyEffort;
};

export type AgyExit = { code: number | null; signal: NodeJS.Signals | null; stderr: string; output: string };
export type AgyProblem = { failure: CallFailure; message: string; spawnCode?: string };

export type AgyListener = {
  onEvent: (event: AgentEvent) => void;
  onResult: (result: AgyResult, lastText: string) => void;
  onProblem: (problem: AgyProblem) => void;
  onExit: (exit: AgyExit) => void;
};

const NO_WEB = 'Antigravity sucht nicht im Internet.';
const ONLY_MAC = 'Antigravity läuft nur auf dem Mac.';
const NOT_INSTALLED = 'Antigravity ist nicht installiert.';
const NOT_LOGGED_IN = 'Antigravity ist nicht angemeldet.';
const NOT_STARTING = 'Antigravity startet nicht.';
const LOGIN_READ = 'Antigravity wollte seine Anmeldung lesen und wurde beendet.';
const STDERR_KEPT_CHARS = 65_536;

const PASSED_ON = ['LANG', 'LC_ALL', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy'];

const environment = (home: string, tmp: string): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(PASSED_ON.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : []))),
  PATH: '/usr/bin:/bin',
  HOME: home,
  TMPDIR: tmp,
  AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
});

const startProblem = (spawnError: SpawnError): AgyProblem => {
  const failure = agyFailure({ spawnError });
  return {
    failure,
    message: failure === 'notFound' ? NOT_INSTALLED : NOT_STARTING,
    spawnCode: spawnCodeOf(spawnError),
  };
};

type Ready = { program: AgyProgram; confine: Confine; login: string };

// Why the web is refused: skills need read_file, and a call that reads the web must never reach files (ADR-021).
function prepare(access: AgentAccess, runtime: AgyRuntime): Ready | AgyProblem {
  if (access.web) return { failure: 'failed', message: NO_WEB };
  if (!runtime.confine) return { failure: 'failed', message: ONLY_MAC };
  const program = runtime.program();
  if (!program) return { failure: 'notFound', message: NOT_INSTALLED };
  const login = path.join(runtime.loginHome, LOGIN_TOKEN);
  if (!fs.existsSync(login)) return { failure: 'notLoggedIn', message: NOT_LOGGED_IN };
  return { program, confine: runtime.confine, login: realPath(login) };
}

// Why detached: with a controlling terminal agy prints a login address and waits for a minute.
export function startAgy(
  order: AgyOrder,
  runtime: AgyRuntime,
  call: AgentCall,
  listener: AgyListener,
): ChildProcessWithoutNullStreams | AgyProblem {
  const access = order.access ?? {};
  const ready = prepare(access, runtime);
  if ('failure' in ready) return ready;
  const { program, confine, login } = ready;
  const { logger, tmp, loginHome } = runtime;
  void sweepEpisodes(tmp, logger);
  const installed = skillStoreDir();
  const store = access.skills && installed ? realPath(installed) : undefined;
  const kid = access.readFiles ? realPath(order.folder) : undefined;
  let opened: string | undefined;
  try {
    const episode = openEpisode({
      instructions: order.instructions,
      access,
      folder: kid ?? order.folder,
      withSchema: !!order.schema,
      loginHome,
      tmp,
    });
    opened = episode.folder;
    const cwd = kid ?? episode.empty;
    const { model, effort, schema, prompt } = order;
    const args = agyArgs({
      store,
      workspace: episode.workspace,
      settings: episode.settings,
      model,
      effort,
      schema,
      prompt,
    });
    const confined = confine(program, { episode: episode.folder, login, store, kid }, args);
    const child = spawn(confined.command, confined.args, {
      cwd,
      detached: true,
      env: environment(episode.home, episode.tmp),
    });
    call.sent('instructions', withNotes(order.instructions, access, kid ?? order.folder));
    if (prompt !== undefined) call.sent('prompt', prompt);
    const readsLogin = loginGuard(login, episode.home, cwd);
    let stderr = '';
    let output = '';
    const events = agyEventReader({
      store,
      onEvent: listener.onEvent,
      onRead: (file) => {
        if (!readsLogin(file)) return;
        child.kill('SIGKILL');
        logger.warn('antigravity', 'login.read.stopped', { correlationId: call.correlationId });
        listener.onProblem({ failure: 'failed', message: LOGIN_READ });
      },
    });
    const reader = lineReader(
      (event) => {
        call.event(event);
        const result = events.take(event);
        if (result) listener.onResult(result, events.lastText());
      },
      (line) => {
        output = (output + redact(line) + '\n').slice(-ERROR_CHARS);
      },
    );
    const remove = () => void removeEpisode(episode.folder, logger);
    child.stdout.on('data', (chunk) => reader.push(chunk));
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-STDERR_KEPT_CHARS);
    });
    // Why: writing to a process that ended or never started must not crash the app.
    child.stdin.on('error', () => {});
    child.on('error', (e) => {
      remove();
      listener.onProblem(startProblem(startError(e, cwd)));
    });
    child.on('close', (code, signal) => {
      reader.end();
      remove();
      listener.onExit({ code, signal, stderr: redact(stderr), output: output.trim() });
    });
    return child;
  } catch (e) {
    if (opened) void removeEpisode(opened, logger);
    // Why only the code: the error of a failed spawn holds the arguments, and with them the prompt.
    const problem = startProblem(startError(e, order.folder));
    logger.warn('antigravity', 'episode.start.failed', { correlationId: call.correlationId, code: problem.spawnCode });
    return problem;
  }
}
