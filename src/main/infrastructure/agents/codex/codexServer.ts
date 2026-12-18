import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';

import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { realPath } from '../../skills/scratch.ts';
import type { CallFailure } from '../shared/agentFailure.ts';
import { ERROR_CHARS, spawnCodeOf, type SpawnError, startError } from '../shared/agentProcess.ts';
import type { Fields } from '../shared/jsonFields.ts';
import { passedOn } from '../shared/passedOn.ts';
import type { ProgramFile } from '../shared/programFile.ts';
import { redact } from '../shared/redact.ts';
import { lineReader } from '../shared/streamLines.ts';
import { type CodexEpisode, openCodexEpisode, removeCodexEpisode, sweepCodexEpisodes } from './codexEpisode.ts';
import { codexFailure } from './codexFailure.ts';
import { codexEnv } from './codexHome.ts';
import { INITIALIZED, NO_EXECUTION, REQUEST, serverArgs, TOKEN_VARIABLE } from './codexProtocol.ts';
import { type CodexRpc, codexRpc, type CodexRpcEvents } from './codexRpc.ts';
import type { ConfineCodex } from './codexSandbox.ts';

export type CodexProblem = { failure: CallFailure; message: string; spawnCode?: string };
export type CodexExit = { code: number | null; signal: NodeJS.Signals | null; stderr: string; output: string };

export type CodexServerOrder = {
  program: ProgramFile;
  confine: ConfineCodex;
  loginHome: string;
  tmp: string;
  token?: string;
  logger: ILogger;
  correlationId?: string;
};

export type CodexServerEvents = CodexRpcEvents & {
  onMessage: (message: Fields) => void;
  onProblem: (problem: CodexProblem) => void;
  onExit: (exit: CodexExit) => void;
};

export type CodexServer = {
  child: ChildProcessWithoutNullStreams;
  rpc: CodexRpc;
  episode: CodexEpisode;
  ready: Promise<void>;
};

export const NOT_INSTALLED = 'Codex ist nicht installiert.';
const NOT_STARTING = 'Codex startet nicht.';
const STDERR_KEPT_CHARS = 65_536;
const OWN_ADDRESSES = ['127.0.0.1', 'localhost'];
const CLIENT = { name: 'ibis_tutor', title: 'Ibis Tutor', version: '1.0.0' };

const startProblem = (spawnError: SpawnError): CodexProblem => {
  const failure = codexFailure({ spawnError });
  return {
    failure,
    message: failure === 'notFound' ? NOT_INSTALLED : NOT_STARTING,
    spawnCode: spawnCodeOf(spawnError),
  };
};

// Why: the MCP server of the app runs on this computer; a proxy must neither get its requests nor its token.
function withoutProxy({ NO_PROXY, no_proxy }: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const given = [NO_PROXY, no_proxy].flatMap((list) => list?.split(',') ?? []).map((address) => address.trim());
  const addresses = [...new Set([...given, ...OWN_ADDRESSES])].filter(Boolean).join(',');
  return { NO_PROXY: addresses, no_proxy: addresses };
}

const environment = (episode: CodexEpisode, loginHome: string, token: string | undefined): NodeJS.ProcessEnv => ({
  ...passedOn(),
  ...withoutProxy(process.env),
  ...codexEnv(loginHome),
  ...NO_EXECUTION,
  HOME: episode.home,
  TMPDIR: episode.tmp,
  ...(token ? { [TOKEN_VARIABLE]: token } : {}),
});

async function greet(rpc: CodexRpc): Promise<void> {
  await rpc.request(REQUEST.initialize, { clientInfo: CLIENT, capabilities: { experimentalApi: true } });
  rpc.notify(INITIALIZED);
}

export function startCodexServer(order: CodexServerOrder, events: CodexServerEvents): CodexServer | CodexProblem {
  const { program, confine, tmp, token, logger, correlationId } = order;
  const loginHome = realPath(order.loginHome);
  void sweepCodexEpisodes(tmp, logger);
  let episode: CodexEpisode | undefined;
  try {
    const opened = openCodexEpisode(tmp);
    episode = opened;
    const confined = confine(program, { episode: opened.folder, login: loginHome }, serverArgs(opened.state));
    const child = spawn(confined.command, confined.args, {
      cwd: opened.empty,
      detached: true,
      env: environment(opened, loginHome, token),
    });
    const rpc = codexRpc((line) => child.stdin.write(line), events);
    let stderr = '';
    let output = '';
    const reader = lineReader(
      (message) => {
        events.onMessage(message);
        rpc.take(message);
      },
      (line) => {
        output = (output + redact(line) + '\n').slice(-ERROR_CHARS);
      },
    );
    const end = () => {
      rpc.close();
      void removeCodexEpisode(opened.folder, logger);
    };
    child.stdout.on('data', (chunk) => reader.push(chunk));
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-STDERR_KEPT_CHARS);
    });
    // Why: writing to a process that ended or never started must not crash the app.
    child.stdin.on('error', () => {});
    child.on('error', (e) => {
      end();
      events.onProblem(startProblem(startError(e, opened.empty)));
    });
    child.on('close', (code, signal) => {
      reader.end();
      end();
      events.onExit({ code, signal, stderr: redact(stderr), output: output.trim() });
    });
    return { child, rpc, episode: opened, ready: greet(rpc) };
  } catch (e) {
    if (episode) void removeCodexEpisode(episode.folder, logger);
    const problem = startProblem(startError(e, tmp));
    logger.warn('codex', 'episode.start.failed', { correlationId, code: problem.spawnCode });
    return problem;
  }
}
