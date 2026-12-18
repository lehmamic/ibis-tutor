import os from 'node:os';

import { appLogger } from '../../system/SwitchableLogger.ts';
import { CHECK_TIMEOUT_MS } from '../programs.ts';
import { endProcess, FORCE_KILL_AFTER_MS } from '../shared/agentProcess.ts';
import type { Fields } from '../shared/jsonFields.ts';
import { programAt } from '../shared/programFile.ts';
import { CodexClosed } from './CodexClosed.ts';
import { nativeCodex } from './codexProgram.ts';
import { codexSandboxFor, type ConfineCodex } from './codexSandbox.ts';
import { startCodexServer } from './codexServer.ts';

export type CodexQuery = (file: string, loginHome: string, method: string) => Promise<Fields>;

// Why open outside macOS: the question starts no thread, so no model and no tool runs.
const unconfined: ConfineCodex = (program, _folders, args) => ({ command: program.command, args });

export async function queryCodex(
  file: string,
  loginHome: string,
  method: string,
  confine: ConfineCodex = codexSandboxFor() ?? unconfined,
): Promise<Fields> {
  const program = programAt(file, nativeCodex);
  if (!program) throw new Error('No Codex program');
  const order = { program, confine, loginHome, tmp: os.tmpdir(), logger: appLogger };
  let failed: (error: Error) => void = () => {};
  const broken = new Promise<never>((_resolve, reject) => (failed = reject));
  // Why silent: after the answer nobody waits for the end of the process any more.
  broken.catch(() => {});
  const server = startCodexServer(order, {
    onMessage: () => {},
    onNotification: () => {},
    onRequest: () => Promise.reject(new CodexClosed()),
    onProblem: ({ message }) => failed(new Error(message)),
    onExit: () => failed(new CodexClosed()),
  });
  if ('failure' in server) throw new Error(server.message);
  const timer = setTimeout(() => failed(new Error(`${method} took too long`)), CHECK_TIMEOUT_MS);
  try {
    return await Promise.race([server.ready.then(() => server.rpc.request(method)), broken]);
  } finally {
    clearTimeout(timer);
    server.child.stdin.end();
    setTimeout(() => endProcess(server.child), FORCE_KILL_AFTER_MS).unref();
  }
}
