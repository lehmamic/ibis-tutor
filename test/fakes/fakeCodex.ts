import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { ConfineCodex } from '../../src/main/infrastructure/agents/codex/codexSandbox.ts';
import type { ProgramFile } from '../../src/main/infrastructure/agents/shared/programFile.ts';

export type CodexStep =
  | { notify: string; params: object }
  | { readFile: { path: string; pages?: string } }
  | { request: string; params: object }
  | { stderr: string }
  | { wait: number }
  | { exit: number };

export type CodexScript = {
  turns?: CodexStep[][];
  silent?: boolean;
  startError?: string;
  turnError?: string;
  answers?: Record<string, object>;
};

// Why: the real Codex accepts any model at the start of a thread and refuses an unknown one only in the turn.
export const CODEX_ACCOUNT_MODELS = ['gpt-6-luna', 'gpt-5.6-luna'];

const SERVER = `
const fs = require('node:fs');
const path = require('node:path');
const script = JSON.parse(fs.readFileSync(path.join(__dirname, 'script.json'), 'utf8'));
const record = (entry) => fs.appendFileSync(path.join(__dirname, 'received.jsonl'), JSON.stringify(entry) + '\\n');
record({ start: { args: process.argv.slice(2), env: process.env, cwd: process.cwd() } });
const send = (message) => process.stdout.write(JSON.stringify(message) + '\\n');
const notify = (method, params) => send({ method, params });
const waiting = new Map();
let nextId = 900;
let turn = 0;
const models = ${JSON.stringify(CODEX_ACCOUNT_MODELS)};
let model = models[0];
const ask = (method, params) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    send({ id, method, params });
  });
async function run(step) {
  if (step.notify) notify(step.notify, step.params);
  if (step.request) await ask(step.request, step.params);
  if (step.stderr) process.stderr.write(step.stderr + '\\n');
  if (step.wait) await new Promise((resolve) => setTimeout(resolve, step.wait));
  if (step.exit !== undefined) process.exit(step.exit);
  if (step.readFile) {
    const id = 'read-' + nextId;
    const item = { type: 'dynamicToolCall', id, tool: 'read_file', arguments: step.readFile };
    notify('item/started', { item: { ...item, status: 'inProgress' } });
    const { result } = await ask('item/tool/call', { callId: id, tool: 'read_file', arguments: step.readFile });
    const status = result && result.success ? 'completed' : 'failed';
    notify('item/completed', { item: { ...item, status } });
  }
}
async function take(message) {
  record(message);
  if (!message.method) return waiting.get(message.id)?.(message);
  if (script.silent || message.id === undefined) return;
  const refuse = (text) => send({ id: message.id, error: { code: -32000, message: text } });
  if (message.method === 'thread/start') {
    if (script.startError) return refuse(script.startError);
    model = message.params.model ?? models[0];
    return send({ id: message.id, result: { thread: { id: 'thread-1' }, model } });
  }
  if (message.method === 'turn/start') {
    if (script.turnError) return refuse(script.turnError);
    send({ id: message.id, result: { turn: { id: 'turn-' + turn, status: 'inProgress' } } });
    if (!models.includes(model)) {
      const text = "The '" + model + "' model is not supported when using Codex with a ChatGPT account.";
      return notify('turn/completed', { turn: { status: 'failed', error: { message: text, codexErrorInfo: 'other' } } });
    }
    for (const step of script.turns[turn++] ?? []) await run(step);
    return;
  }
  send({ id: message.id, result: (script.answers ?? {})[message.method] ?? {} });
}
let rest = '';
process.stdin.on('data', (chunk) => {
  rest += chunk;
  const lines = rest.split('\\n');
  rest = lines.pop();
  for (const line of lines) if (line) void take(JSON.parse(line));
});
process.stdin.on('end', () => process.exit(0));
`;

export type Received = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
  start?: { args: string[]; env: Record<string, string>; cwd: string };
};

export type FakeCodex = { program: ProgramFile; loginHome: string; tmp: string; received: () => Received[] };

export function fakeCodex(script: CodexScript): FakeCodex {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fake-codex-')));
  const at = (...names: string[]) => path.join(folder, ...names);
  for (const dir of ['program', 'tmp', 'login']) fs.mkdirSync(at(dir));
  fs.writeFileSync(at('program', 'script.json'), JSON.stringify(script));
  fs.writeFileSync(at('login', 'auth.json'), 'made-up-login');
  const command = at('program', 'codex');
  fs.writeFileSync(command, `#!${process.execPath}\n${SERVER}`, { mode: 0o755 });
  const log = at('program', 'received.jsonl');
  return {
    program: { command, folder: at('program') },
    loginHome: at('login'),
    tmp: at('tmp'),
    received: () =>
      fs.existsSync(log)
        ? fs
            .readFileSync(log, 'utf8')
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line) as Received)
        : [],
  };
}

// Why: sandbox-exec exists only on macOS; the sandbox itself is tested in codexSandbox.test.ts.
export const openCodex: ConfineCodex = (program, _folders, args) => ({ command: program.command, args });

export const codexItem = (item: object, done = true): CodexStep => ({
  notify: done ? 'item/completed' : 'item/started',
  params: { item },
});

export const codexAnswer = (text: string, id = 'answer-1'): CodexStep[] => [
  codexItem({ type: 'agentMessage', id, text: '' }, false),
  { notify: 'item/agentMessage/delta', params: { itemId: id, delta: text } },
  codexItem({ type: 'agentMessage', id, text }),
];

export const codexUsage = (inputTokens: number, outputTokens: number): CodexStep => ({
  notify: 'thread/tokenUsage/updated',
  params: { tokenUsage: { total: { inputTokens, outputTokens, cachedInputTokens: 0 } } },
});

export const codexLimits = (...windows: [usedPercent: number, resetsAt?: number][]): CodexStep => ({
  notify: 'account/rateLimits/updated',
  params: {
    rateLimits: {
      limitId: 'codex',
      ...Object.fromEntries(
        windows.map(([usedPercent, resetsAt], i) => [i ? 'secondary' : 'primary', { usedPercent, resetsAt }]),
      ),
    },
  },
});

export const codexDone: CodexStep = {
  notify: 'turn/completed',
  params: { turn: { status: 'completed', error: null } },
};

export const codexFailed = (message: string, codexErrorInfo: unknown = 'other'): CodexStep => ({
  notify: 'turn/completed',
  params: { turn: { status: 'failed', error: { message, codexErrorInfo } } },
});

export const codexTurn = (text: string, id = 'answer-1'): CodexStep[] => [
  ...codexAnswer(text, id),
  codexUsage(3, 5),
  codexDone,
];
