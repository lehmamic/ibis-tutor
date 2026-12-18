import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import type { AgentAccess, AgentActivity, AgentEvent, AgentReply } from '../../../application/abstractions/IAgent.ts';
import { setPathReady, whenPathReady } from '../../system/shellPath.ts';
import type { ClaudeEffort } from './ClaudeAgentSetup.ts';
import { askClaude } from './claudeAsk.ts';
import { startConversation } from './claudeConversation.ts';
import { endProcess, FORCE_KILL_AFTER_MS } from './claudeProcess.ts';

const unixOnly = { skip: process.platform === 'win32' };
const WISH = 'a secret wish about a purple fox';

const FAKE_CLAUDE = `#!/bin/sh
case "$FAKE_CLAUDE_MODE" in
  ok) echo '{"type":"result","is_error":false,"result":"<svg></svg>"}' ;;
  stream)
    echo '{"type":"system","subtype":"init","model":"claude-sonnet-4-6"}'
    echo '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"/kid/material/a.jpg"}}]}}'
    echo '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"ok"}]}}'
    echo '{"type":"stream_event","event":{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}}'
    printf '%s' '{"type":"result","is_error":false,"result":"{\\"words\\":[]}"}' ;;
  limits)
    echo '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":1797894000,"rateLimitType":"seven_day"}}'
    echo '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed_warning","resetsAt":1797894000,"rateLimitType":"five_hour"}}'
    echo '{"type":"rate_limit_event","rate_limit_info":{"status":"rejected","rateLimitType":"five_hour"}}'
    echo '{"type":"result","is_error":false,"result":"ok","usage":{"input_tokens":3,"output_tokens":5},"modelUsage":{"claude-opus-4-6":{}}}' ;;
  turns)
    echo '{"type":"system","subtype":"init","model":"claude-sonnet-4-6"}'
    echo '{"type":"result","is_error":false,"result":"ok"}'
    echo '{"type":"result","is_error":true,"result":"Prompt is too long"}' ;;
  arguments) printf '{"type":"result","is_error":false,"result":"%s"}' "$(printf '%s ' "$@" | tr -d '"\\\\' | tr '\\n' ' ')" ;;
  recordArgs) printf '%s ' "$@" > "$FAKE_CLAUDE_ARGS"; echo '{"type":"result","is_error":false,"result":"ok"}' ;;
  slowAfterInit) echo '{"type":"system","subtype":"init","model":"claude-sonnet-4-6"}'; exec sleep 20 ;;
  error) echo '{"type":"result","is_error":true,"result":"Prompt is too long"}' ;;
  login) echo 'Not logged in. Please run /login' >&2; echo '{"is_error":true,"result":"Not logged in"}'; exit 1 ;;
  answerThenCrash) echo '{"type":"result","is_error":false,"result":"MARKER answer"}'; echo 'something broke' >&2; exit 3 ;;
  cutAnswer) printf '%s' '{"type":"assistant","message":{"content":[{"type":"text","text":"MARKER answ'; exit 3 ;;
  crash) echo 'something broke' >&2; exit 3 ;;
  plainLogin) echo 'Invalid API key · Please run /login'; exit 1 ;;
  slow) exec sleep 20 ;;
  killed) kill -9 $$ ;;
esac
`;

function fakeClaude(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-claude-'));
  const file = path.join(dir, 'claude');
  fs.writeFileSync(file, FAKE_CLAUDE, { mode: 0o755 });
  return file;
}

async function ask(
  mode: string,
  more: {
    timeLimitMs?: number;
    signal?: AbortSignal;
    command?: string;
    folder?: string;
    onEvent?: (event: AgentEvent) => void;
    effort?: ClaudeEffort;
    access?: AgentAccess;
    schema?: object;
  } = {},
) {
  process.env.FAKE_CLAUDE_MODE = mode;
  const logger = new MemoryLogger();
  const started = Date.now();
  const answer = await askClaude({
    kind: 'avatar',
    instructions: 'Draw.',
    prompt: WISH,
    folder: os.tmpdir(),
    model: 'sonnet',
    command: more.command ?? fakeClaude(),
    logger,
    ...more,
  });
  return { answer, logger, tookMs: Date.now() - started };
}

const aboveDebug = (logger: MemoryLogger) => JSON.stringify(logger.entries.filter((e) => e.level !== 'debug'));

const reasonOf = (answer: AgentReply) => (answer.ok ? 'ok' : (answer.setup ?? answer.kind));

const activitiesOf = (events: AgentEvent[]): AgentActivity[] =>
  events.flatMap((e) => (e.type === 'activity' ? [e.activity] : []));

test('a good answer is ok and logged as one call, the prompt only at debug', unixOnly, async () => {
  const { answer, logger } = await ask('ok');
  assert.deepEqual(answer, { ok: true, text: '<svg></svg>' });
  assert.deepEqual(
    logger.entries.map((e) => [e.level, e.event, e.fields?.part, e.fields?.content, e.fields?.outcome]),
    [
      ['info', 'call.started', undefined, undefined, undefined],
      ['debug', 'call.sent', 'instructions', 'Draw.', undefined],
      ['debug', 'call.sent', 'prompt', WISH, undefined],
      ['debug', 'call.answered', undefined, '<svg></svg>', undefined],
      ['info', 'call.finished', undefined, undefined, 'ok'],
    ],
  );
  const end = logger.at('info')[1].fields!;
  assert.equal(end.kind, 'avatar');
  assert.equal(end.model, 'sonnet');
  assert.equal(end.exitCode, 0);
  assert.ok(!aboveDebug(logger).includes(WISH));
});

test(
  'a job hears what Claude does and gets the answer of the last event, also without a final newline',
  unixOnly,
  async () => {
    const events: AgentEvent[] = [];
    const { answer, logger } = await ask('stream', { onEvent: (e) => events.push(e) });
    assert.deepEqual(answer, { ok: true, text: '{"words":[]}' });
    assert.deepEqual(events[0], { type: 'usage', model: 'claude-sonnet-4-6' });
    assert.deepEqual(events.at(-1), { type: 'done', ended: true });
    assert.deepEqual(activitiesOf(events), [
      { type: 'read', file: 'a.jpg' },
      { type: 'readDone', file: 'a.jpg' },
      { type: 'answer' },
    ]);
    const end = logger.at('info').at(-1)!.fields!;
    assert.equal(typeof end.firstEventMs, 'number');
    assert.equal(end.resolvedModel, 'claude-sonnet-4-6');
    assert.equal(end.toolCalls, 1);
  },
);

test('the effort of a task reaches Claude, and without one Claude decides', unixOnly, async () => {
  const low = await ask('arguments', { effort: 'low' });
  assert.match(low.answer.ok ? low.answer.text : '', / --model sonnet --effort low /);
  const unset = await ask('arguments');
  assert.match(unset.answer.ok ? unset.answer.text : '', / --model sonnet /);
  assert.doesNotMatch(unset.answer.ok ? unset.answer.text : '', /--effort/);
});

test(
  'a job that reads files gets Read only as a tool, never pre-allowed, so it reads only its own folders',
  unixOnly,
  async () => {
    const { answer } = await ask('arguments', {
      access: {
        readFiles: true,
        skills: true,
        appTools: { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'e1', tools: ['find_representations'] },
      },
    });
    const text = answer.ok ? answer.text : '';
    assert.match(text, / --tools Read,Skill /);
    assert.match(text, / --allowedTools Skill,mcp__ibis__find_representations /);
    assert.match(
      text,
      / --mcp-config \{mcpServers:\{ibis:\{type:http,url:http:\/\/127.0.0.1:1\/mcp,headers:\{Authorization:Bearer secret\}\}\}\} /,
    );
  },
);

test('a schema reaches Claude as --json-schema, and without one there is none', unixOnly, async () => {
  const withSchema = await ask('arguments', { schema: { type: 'object' } });
  assert.match(withSchema.answer.ok ? withSchema.answer.text : '', / --json-schema \{type:object\} /);
  const without = await ask('arguments');
  assert.doesNotMatch(without.answer.ok ? without.answer.text : '', /--json-schema/);
});

test('rate limit events become limit events, and the call log warns about each', unixOnly, async () => {
  const events: AgentEvent[] = [];
  const { answer, logger } = await ask('limits', { onEvent: (e) => events.push(e) });
  assert.deepEqual(answer, { ok: true, text: 'ok' });
  assert.deepEqual(
    events.filter((e) => e.type === 'limit'),
    [
      { type: 'limit', level: 'warning', resetsAt: new Date(1797894000 * 1000).toISOString() },
      { type: 'limit', level: 'exhausted' },
    ],
  );
  assert.deepEqual(
    events.find((e) => e.type === 'usage'),
    { type: 'usage', model: 'claude-opus-4-6', inputTokens: 3, outputTokens: 5 },
  );
  assert.deepEqual(
    logger.at('warn').map((e) => [e.event, e.fields?.level]),
    [
      ['call.limit', 'warning'],
      ['call.limit', 'exhausted'],
    ],
  );
});

test('a failed call ends with an error event that names its kind', unixOnly, async () => {
  const events: AgentEvent[] = [];
  await ask('login', { onEvent: (e) => events.push(e) });
  assert.deepEqual(events.at(-1), {
    type: 'error',
    kind: 'failed',
    setup: 'notLoggedIn',
    message: 'Not logged in',
    ended: true,
  });
});

test('an error result is a failure with its text, also in the log', unixOnly, async () => {
  const { answer, logger } = await ask('error');
  assert.equal(answer.ok, false);
  assert.equal(answer.ok ? '' : answer.error, 'Prompt is too long');
  assert.equal(logger.at('warn')[0].fields!.reason, 'Prompt is too long');
});

test('a login problem is notLoggedIn, with the end of stderr in the log', unixOnly, async () => {
  const { answer, logger } = await ask('login');
  assert.equal(reasonOf(answer), 'notLoggedIn');
  const end = logger.at('warn')[0].fields!;
  assert.equal(end.exitCode, 1);
  assert.equal(end.stderrTail, 'Not logged in. Please run /login');
  assert.ok(!aboveDebug(logger).includes(WISH));
});

test('a plain text error on stdout is kept and still recognised as a login problem', unixOnly, async () => {
  const { answer } = await ask('plainLogin');
  assert.equal(reasonOf(answer), 'notLoggedIn');
  assert.equal(answer.ok ? '' : answer.error, 'Invalid API key · Please run /login');
});

test('another crash is failed, with the reason in the log', unixOnly, async () => {
  const { answer, logger } = await ask('crash');
  assert.equal(reasonOf(answer), 'failed');
  assert.equal(logger.at('warn')[0].fields!.reason, 'something broke');
});

test('an answer before a crash is no reason and stays at debug', unixOnly, async () => {
  const { logger } = await ask('answerThenCrash');
  assert.equal(logger.at('warn')[0].fields!.reason, 'something broke');
  assert.ok(!aboveDebug(logger).includes('MARKER'));
});

test('an answer cut off by a crash is no reason and no error text', unixOnly, async () => {
  const { answer, logger } = await ask('cutAnswer');
  assert.equal(answer.ok ? '' : answer.error, 'Unbekannter Fehler');
  assert.equal(logger.at('warn')[0].fields!.reason, 'Unbekannter Fehler');
  assert.ok(!aboveDebug(logger).includes('MARKER'));
});

test('a call that takes too long ends at the time limit', unixOnly, async () => {
  const { answer, logger, tookMs } = await ask('slow', { timeLimitMs: 300 });
  assert.equal(reasonOf(answer), 'timeout');
  assert.ok(tookMs < 2000, `took ${tookMs} ms`);
  assert.equal(logger.at('warn')[0].fields!.outcome, 'timeout');
});

test('a call that takes too long still logs the model that answered', unixOnly, async () => {
  const { logger } = await ask('slowAfterInit', { timeLimitMs: 1000 });
  const end = logger.at('warn')[0].fields!;
  assert.equal(end.outcome, 'timeout');
  assert.equal(end.resolvedModel, 'claude-sonnet-4-6');
});

test('a cancel ends the call at once and is logged calmly', unixOnly, async () => {
  const drawing = new AbortController();
  setTimeout(() => drawing.abort(), 100);
  const { answer, logger, tookMs } = await ask('slow', { signal: drawing.signal });
  assert.equal(reasonOf(answer), 'cancelled');
  assert.ok(tookMs < 2000, `took ${tookMs} ms`);
  assert.equal(logger.at('warn').length, 0);
});

test('a missing claude program is notFound', async () => {
  const { answer } = await ask('ok', { command: path.join(os.tmpdir(), 'no-such-folder', 'claude') });
  assert.equal(reasonOf(answer), 'notFound');
});

test('a missing working folder is not reported as a missing claude program', unixOnly, async () => {
  const { answer, logger } = await ask('ok', { folder: path.join(os.tmpdir(), 'ibis-no-such-folder', 'kid') });
  assert.equal(reasonOf(answer), 'failed');
  assert.equal(answer.ok ? '' : answer.error, 'Claude Code startet nicht.');
  const end = logger.at('warn')[0].fields!;
  assert.equal(end.outcome, 'failed');
  assert.equal(end.spawnCode, 'folderMissing');
});

test('a conversation killed by a signal is logged as a failure, not ok', unixOnly, async () => {
  const fakeDir = path.dirname(fakeClaude());
  const oldPath = process.env.PATH;
  process.env.PATH = `${fakeDir}${path.delimiter}${oldPath ?? ''}`;
  process.env.FAKE_CLAUDE_MODE = 'killed';
  const logger = new MemoryLogger();
  try {
    const exit = await new Promise<AgentEvent>((resolve) => {
      startConversation({
        kind: 'talk',
        kidId: 'kim',
        instructions: 'Talk.',
        folder: os.tmpdir(),
        access: {},
        onEvent: (e) => {
          if ((e.type === 'done' || e.type === 'error') && e.ended) resolve(e);
        },
        logger,
      });
    });
    assert.equal(exit.type, 'error');
    const end = logger.at('warn')[0].fields!;
    assert.equal(end.outcome, 'failed');
    assert.equal(end.signal, 'SIGKILL');
  } finally {
    process.env.PATH = oldPath;
  }
});

test('a conversation gets the model and the effort of the settings', unixOnly, async () => {
  const fakeDir = path.dirname(fakeClaude());
  const oldPath = process.env.PATH;
  process.env.PATH = `${fakeDir}${path.delimiter}${oldPath ?? ''}`;
  process.env.FAKE_CLAUDE_MODE = 'recordArgs';
  process.env.FAKE_CLAUDE_ARGS = path.join(fakeDir, 'args.txt');
  try {
    await new Promise<void>((resolve) => {
      startConversation({
        kind: 'talk',
        kidId: 'kim',
        instructions: 'Talk.',
        folder: os.tmpdir(),
        access: {},
        model: 'opus',
        effort: 'high',
        onEvent: (e) => {
          if (e.type === 'done' && e.ended) resolve();
        },
        logger: new MemoryLogger(),
      });
    });
    assert.match(fs.readFileSync(process.env.FAKE_CLAUDE_ARGS, 'utf8'), / --model opus --effort high /);
  } finally {
    process.env.PATH = oldPath;
    delete process.env.FAKE_CLAUDE_ARGS;
  }
});

test(
  'each turn of a conversation ends with done or an error that keeps the session, then the end',
  unixOnly,
  async () => {
    process.env.FAKE_CLAUDE_MODE = 'turns';
    const events: AgentEvent[] = [];
    await new Promise<void>((resolve) => {
      startConversation({
        kind: 'practice',
        kidId: 'kim',
        instructions: 'Practise.',
        folder: os.tmpdir(),
        access: {},
        command: fakeClaude(),
        onEvent: (e) => {
          events.push(e);
          if ((e.type === 'done' || e.type === 'error') && e.ended) resolve();
        },
        logger: new MemoryLogger(),
      });
    });
    assert.deepEqual(
      events.filter((e) => e.type === 'done' || e.type === 'error'),
      [
        { type: 'done', ended: false },
        { type: 'error', kind: 'failed', message: 'Prompt is too long', ended: false },
        { type: 'done', ended: true },
      ],
    );
  },
);

test('cancel ends a conversation at once, calmly, and reports no end', unixOnly, async () => {
  process.env.FAKE_CLAUDE_MODE = 'slow';
  const events: AgentEvent[] = [];
  const logger = new MemoryLogger();
  const cancelled = startConversation({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'Talk.',
    folder: os.tmpdir(),
    access: {},
    command: fakeClaude(),
    onEvent: (e) => events.push(e),
    logger,
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  cancelled.cancel();
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepEqual(events, []);
  assert.equal(logger.at('warn').length, 0);
  assert.equal(logger.entries.at(-1)?.fields?.outcome, 'ok');
});

test('a process that ignores SIGTERM is killed for sure', unixOnly, async () => {
  const child = spawn('/bin/sh', ['-c', "trap '' TERM; echo ready; while true; do sleep 0.1; done"]);
  const exited = new Promise<NodeJS.Signals | null>((resolve) => child.on('exit', (_code, signal) => resolve(signal)));
  await new Promise((resolve) => child.stdout.once('data', resolve));
  endProcess(child);
  const signal = await Promise.race([
    exited,
    new Promise((resolve) => setTimeout(() => resolve('still running'), FORCE_KILL_AFTER_MS + 2000)),
  ]);
  assert.equal(signal, 'SIGKILL');
});

test('a Claude call waits until the PATH is ready', unixOnly, async () => {
  let pathIsReady: () => void = () => {};
  setPathReady(new Promise<void>((resolve) => (pathIsReady = resolve)));
  try {
    let done = false;
    const call = ask('ok').then((result) => ((done = true), result));
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(done, false);
    pathIsReady();
    const { answer } = await call;
    assert.deepEqual(answer, { ok: true, text: '<svg></svg>' });
  } finally {
    setPathReady(Promise.resolve());
  }
});

test('a failed PATH lookup still lets Claude calls run', async () => {
  setPathReady(Promise.reject(new Error('no shell')));
  try {
    await whenPathReady();
  } finally {
    setPathReady(Promise.resolve());
  }
});
