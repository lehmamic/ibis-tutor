import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { AGENT_TIME_LIMIT_MS, type AgentAccess, type AgentEvent } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { realPath } from '../../skills/scratch.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import type { AgentCall } from '../shared/agentCallLog.ts';
import { endProcess, FORCE_KILL_AFTER_MS } from '../shared/agentProcess.ts';
import { grantedAppTools, grantsScripts } from '../shared/appTools.ts';
import { objectOf, textOf } from '../shared/jsonFields.ts';
import type { ProgramFile } from '../shared/programFile.ts';
import { redact } from '../shared/redact.ts';
import { skillStoreDir } from '../skillStore.ts';
import { type CodexEffort, modelOfStart } from './codexCall.ts';
import { CodexClosed } from './CodexClosed.ts';
import { codexEventReader, type CodexResult } from './codexEvents.ts';
import { codexFailure } from './codexFailure.ts';
import { codexHome } from './codexHome.ts';
import { withCodexNotes } from './codexNotes.ts';
import { findCodex } from './codexProgram.ts';
import { appServerConfig, AUTH_FILE, READ_FILE, REQUEST, TOOL_CALL } from './codexProtocol.ts';
import { codexSandboxFor, type ConfineCodex } from './codexSandbox.ts';
import { strictSchema } from './codexSchema.ts';
import { type CodexExit, type CodexProblem, NOT_INSTALLED, startCodexServer } from './codexServer.ts';
import { readFileSpec, readReleasedFile } from './readFileTool.ts';

export type CodexRuntime = {
  program: () => ProgramFile | null;
  confine: ConfineCodex | null;
  loginHome: string;
  tmp: string;
  quietLimitMs: number;
  logger: ILogger;
};

export const codexRuntime = (given: Partial<CodexRuntime> = {}): CodexRuntime => ({
  program: findCodex,
  confine: codexSandboxFor(),
  loginHome: codexHome(),
  tmp: os.tmpdir(),
  quietLimitMs: AGENT_TIME_LIMIT_MS,
  logger: appLogger,
  ...given,
});

export type CodexOrder = {
  instructions: string;
  folder: string;
  access?: AgentAccess;
  schema?: object;
  model?: string;
  effort?: CodexEffort;
};

export type CodexListener = {
  onEvent: (event: AgentEvent) => void;
  onResult: (result: CodexResult, lastText: string) => void;
  onProblem: (problem: CodexProblem) => void;
  onExit: (exit: CodexExit) => void;
  onActivity?: () => void;
};

export type CodexSession = {
  child: ChildProcess;
  turn(text: string): void;
  toolRunning(): boolean;
  close(): void;
};

const NO_WEB = 'Codex sucht nicht im Internet.';
const ONLY_MAC = 'Codex läuft nur auf dem Mac.';
const NOT_LOGGED_IN = 'Codex ist nicht angemeldet.';
const FORBIDDEN_TOOL = 'Codex wollte ein gesperrtes Werkzeug benutzen und wurde beendet.';
const NOT_ANSWERING = 'Codex antwortet nicht.';

type Ready = { program: ProgramFile; confine: ConfineCodex };

// Why the web is refused: skills need files, and a call that reads the web must never reach files (ADR-021).
function prepare(access: AgentAccess, runtime: CodexRuntime): Ready | CodexProblem {
  if (access.web) return { failure: 'failed', message: NO_WEB };
  if (!runtime.confine) return { failure: 'failed', message: ONLY_MAC };
  const program = runtime.program();
  if (!program) return { failure: 'notFound', message: NOT_INSTALLED };
  if (!fs.existsSync(path.join(runtime.loginHome, AUTH_FILE)))
    return { failure: 'notLoggedIn', message: NOT_LOGGED_IN };
  return { program, confine: runtime.confine };
}

const problemOf = (e: unknown): CodexProblem => {
  const message = redact(e instanceof Error ? e.message : '') || NOT_ANSWERING;
  return { failure: codexFailure({ message }), message };
};

export function startCodex(
  order: CodexOrder,
  runtime: CodexRuntime,
  call: AgentCall,
  listener: CodexListener,
): CodexSession | CodexProblem {
  const access = order.access ?? {};
  const ready = prepare(access, runtime);
  if ('failure' in ready) return ready;
  const { logger, tmp, loginHome } = runtime;
  const { correlationId } = call;
  const installed = skillStoreDir();
  const store = access.skills && installed ? realPath(installed) : undefined;
  const folder = realPath(order.folder);
  const kid = access.readFiles ? folder : undefined;
  const reads = !!kid || !!store;

  const forbidden = (item: string): void => {
    if (!('child' in server)) return;
    server.child.kill('SIGKILL');
    logger.warn('codex', 'tool.forbidden', { correlationId, item });
    listener.onProblem({ failure: 'failed', message: FORBIDDEN_TOOL });
  };
  const events = codexEventReader({ store, onEvent: listener.onEvent, onForbidden: forbidden });

  const server = startCodexServer(
    { ...ready, loginHome, tmp, token: access.appTools?.token, logger, correlationId },
    {
      onMessage: (message) => call.event(message),
      onNotification(method, params) {
        const result = events.take(method, params);
        if (result) listener.onResult(result, events.lastText());
        listener.onActivity?.();
      },
      async onRequest(method, params) {
        if (method !== TOOL_CALL || params.tool !== READ_FILE || !reads || !('episode' in server))
          throw new Error('refused');
        return readReleasedFile(objectOf(params.arguments), { kid, store, scratch: server.episode.tmp });
      },
      onProblem: listener.onProblem,
      onExit: listener.onExit,
    },
  );
  if ('failure' in server) return server;
  const { child, rpc, episode } = server;

  const instructions = withCodexNotes(order.instructions, access, { folder, store });
  call.sent('instructions', instructions);
  const { appTools } = access;
  const { model, effort, schema } = order;

  const started = server.ready.then(async () => {
    const thread = await rpc.request(REQUEST.threadStart, {
      ephemeral: true,
      environments: [],
      approvalPolicy: 'never',
      sandbox: 'read-only',
      cwd: episode.empty,
      baseInstructions: instructions,
      ...(model ? { model } : {}),
      ...(reads ? { dynamicTools: [readFileSpec] } : {}),
      ...(appTools ? { config: appServerConfig(appTools.url, grantedAppTools(appTools, grantsScripts(access))) } : {}),
    });
    const running = modelOfStart({ result: thread });
    if (running) listener.onEvent({ type: 'usage', model: running });
    return textOf(objectOf(thread.thread).id);
  });
  started.catch((e: unknown) => {
    // Why silent when it ended: the end of the process reports its own error.
    if (e instanceof CodexClosed) return;
    endProcess(child);
    listener.onProblem(problemOf(e));
  });

  const startTurn = async (text: string): Promise<void> => {
    // Why silent: a start that failed is already reported.
    const threadId = await started.catch(() => null);
    if (threadId === null) return;
    try {
      await rpc.request(REQUEST.turnStart, {
        threadId,
        input: [{ type: 'text', text }],
        ...(effort ? { effort } : {}),
        ...(schema ? { outputSchema: strictSchema(schema) } : {}),
      });
    } catch (e) {
      if (e instanceof CodexClosed) return;
      const { failure, message } = problemOf(e);
      listener.onResult({ ok: false, failure, error: message }, '');
    }
  };

  return {
    child,
    turn: (text) => void startTurn(text),
    toolRunning: events.toolRunning,
    // Why the end of the input first: Codex ends by itself then and never in the middle of renewing its login.
    close() {
      child.stdin.end();
      setTimeout(() => endProcess(child), FORCE_KILL_AFTER_MS).unref();
    },
  };
}
