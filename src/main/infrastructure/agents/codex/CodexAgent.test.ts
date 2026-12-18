import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import {
  codexAnswer,
  codexDone,
  codexFailed,
  codexItem,
  codexLimits,
  type CodexScript,
  type CodexStep,
  codexTurn,
  codexUsage,
  fakeCodex,
  openCodex,
} from '../../../../../test/fakes/fakeCodex.ts';
import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { useTempIbisHome } from '../../../../../test/helpers/tempIbisHome.ts';
import type { AgentEvent, AgentTask } from '../../../application/abstractions/IAgent.ts';
import type { CodexCallSettings } from './codexCall.ts';
import type { CodexRuntime } from './codexRun.ts';

const home = await useTempIbisHome('ibis-codex-');
const { CodexAgent } = await import('./CodexAgent.ts');
const { kidFolder } = await import('../../persistence/storage.ts');
const { installSkillStore } = await import('../skillStore.ts');

const unixOnly = { skip: process.platform === 'win32' };
const folder = kidFolder('kim');
fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder, 'words.txt'), 'le chien');
await installSkillStore(path.resolve(import.meta.dirname, '../../../../..'), home);

const TOKEN = 'secret-token-4711';
const TASK: AgentTask = { kind: 'test', instructions: 'Answer.', prompt: 'hi', folder };
const APP_TOOLS = { url: 'http://127.0.0.1:1/mcp', token: TOKEN, callId: 'episode-1' };
const RESET_S = 1_893_488_400;
const isoOf = (seconds: number) => new Date(seconds * 1000).toISOString();

const CHOSEN: CodexCallSettings = { model: 'gpt-6-luna', effort: 'low' };

function setUp(script: CodexScript, runtime: Partial<CodexRuntime> = {}, skillScripts = true, settings = CHOSEN) {
  const fake = fakeCodex(script);
  const logger = new MemoryLogger();
  const agent = new CodexAgent({
    call: () => settings,
    skillScripts: () => skillScripts,
    runtime: {
      program: () => fake.program,
      confine: openCodex,
      loginHome: fake.loginHome,
      tmp: fake.tmp,
      logger,
      ...runtime,
    },
  });
  const sent = (method: string) => fake.received().filter((m) => m.method === method);
  return { agent, fake, logger, sent };
}

async function heard(script: CodexScript, more: Partial<AgentTask> = {}) {
  const world = setUp(script);
  const events: AgentEvent[] = [];
  const reply = await world.agent.ask({ ...TASK, ...more, onEvent: (e) => events.push(e) });
  return { ...world, events, reply };
}

async function emptied(tmp: string): Promise<boolean> {
  const until = Date.now() + 5_000;
  while (fs.readdirSync(tmp).length && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
  return !fs.readdirSync(tmp).length;
}

const OK: CodexScript = { turns: [codexTurn('Hello.')] };

test('the thread starts without an execution environment, approvals or a transcript', unixOnly, async () => {
  const { sent, fake } = await heard(OK, { access: { readFiles: true, skills: true, appTools: APP_TOOLS } });
  const [thread] = sent('thread/start').map((m) => m.params!);
  assert.deepEqual(
    [thread.environments, thread.ephemeral, thread.approvalPolicy, thread.sandbox, thread.model],
    [[], true, 'never', 'read-only', 'gpt-6-luna'],
  );
  assert.ok(String(thread.cwd).startsWith(fake.tmp));
  const [{ start }] = fake.received();
  assert.equal(start!.env.CODEX_EXEC_SERVER_URL, 'none');
  for (const off of ['shell_tool', 'view_image', 'hooks', 'multi_agent', 'apps', 'plugins', 'computer_use'])
    assert.ok(start!.args.includes(`features.${off}=false`), off);
  for (const option of ['web_search="disabled"', 'project_doc_max_bytes=0', 'history.persistence="none"'])
    assert.ok(start!.args.includes(option), option);
});

test('the app tools are allowed by name, and the token is only in the environment', unixOnly, async () => {
  const appTools = { ...APP_TOOLS, tools: ['find_representations'] as const };
  const { sent, fake, logger } = await heard(OK, { access: { appTools } });
  const config = sent('thread/start')[0].params!.config as Record<string, unknown>;
  assert.equal(config['mcp_servers.ibis.url'], APP_TOOLS.url);
  assert.deepEqual(config['mcp_servers.ibis.enabled_tools'], ['find_representations']);
  const [{ start }, ...messages] = fake.received();
  assert.equal(start!.env[String(config['mcp_servers.ibis.bearer_token_env_var'])], TOKEN);
  assert.ok(!JSON.stringify([start!.args, messages, logger.entries]).includes(TOKEN));
});

test("Codex gets a home of its own, Ibis' login and no other variable of the user", unixOnly, async () => {
  const keys = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'CODEX_ACCESS_TOKEN', 'IBIS_PROBE'];
  for (const key of keys) process.env[key] = 'purple-fox';
  const { fake } = await heard(OK);
  for (const key of keys) delete process.env[key];
  const { env } = fake.received()[0].start!;
  assert.ok(!JSON.stringify(env).includes('purple-fox'));
  assert.equal(env.CODEX_HOME, fs.realpathSync(fake.loginHome));
  assert.ok(env.HOME.startsWith(fake.tmp) && env.TMPDIR.startsWith(fake.tmp));
});

test("the app's own server is reached past a proxy, with the exceptions of the user", unixOnly, async () => {
  const before = { NO_PROXY: process.env.NO_PROXY, no_proxy: process.env.no_proxy };
  const cases: [Record<string, string>, string][] = [
    [{}, '127.0.0.1,localhost'],
    [{ NO_PROXY: 'intern.example' }, 'intern.example,127.0.0.1,localhost'],
    [{ NO_PROXY: 'a.example', no_proxy: 'b.example, localhost' }, 'a.example,b.example,localhost,127.0.0.1'],
  ];
  try {
    for (const [given, expected] of cases) {
      delete process.env.NO_PROXY;
      delete process.env.no_proxy;
      Object.assign(process.env, given);
      const { env } = (await heard(OK)).fake.received()[0].start!;
      assert.deepEqual([env.NO_PROXY, env.no_proxy], [expected, expected]);
    }
  } finally {
    for (const [name, value] of Object.entries(before))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  }
});

test('the instructions name every skill of the store with its file, and the tool to read it', unixOnly, async () => {
  const { sent } = await heard(OK, { access: { skills: true, readFiles: true } });
  const { baseInstructions, dynamicTools } = sent('thread/start')[0].params!;
  assert.match(String(baseInstructions), /- material: Reads photos.*\(\/.*material\/SKILL\.md\)/);
  assert.match(String(baseInstructions), /- solve-math-rigorously: World-class/);
  assert.ok(String(baseInstructions).includes(fs.realpathSync(folder)));
  assert.deepEqual(
    (dynamicTools as { name: string }[]).map((tool) => tool.name),
    ['read_file'],
  );
});

test('without files and skills there is no tool to read, and a call of it is refused', unixOnly, async () => {
  const { sent, fake } = await heard({ turns: [[{ readFile: { path: 'words.txt' } }, ...codexTurn('Hello.')]] });
  assert.equal(sent('thread/start')[0].params!.dynamicTools, undefined);
  assert.ok(fake.received().some((m) => m.error));
  assert.ok(!JSON.stringify(fake.received()).includes('le chien'));
});

test('without ready skill scripts the agent is not told about them', unixOnly, async () => {
  const access = { skills: true, skillScripts: true, appTools: APP_TOOLS };
  for (const ready of [true, false]) {
    const { agent, sent } = setUp(OK, {}, ready);
    await agent.ask({ ...TASK, access });
    const { baseInstructions } = sent('thread/start')[0].params!;
    assert.equal(String(baseInstructions).includes('Run the Python scripts of a skill only'), ready);
  }
});

test('a file of the child and a skill are read by the app and reported as activities', unixOnly, async () => {
  const skill = path.join(fs.realpathSync(home), 'agent-skills', '.agents', 'skills', 'material', 'SKILL.md');
  const reads: CodexStep[] = ['words.txt', skill, '../other.txt'].map((file) => ({ readFile: { path: file } }));
  const { events, fake, logger } = await heard(
    {
      turns: [
        [
          ...reads,
          codexItem({ type: 'mcpToolCall', id: 'd', server: 'ibis', tool: 'draw_representation' }, false),
          ...codexTurn('Hello.'),
        ],
      ],
    },
    { access: { readFiles: true, skills: true } },
  );
  const answers = fake.received().flatMap((m) => (m.result ? [m.result.success] : []));
  assert.deepEqual(answers, [true, true, false]);
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'activity' ? [e.activity] : [])),
    [
      { type: 'read', file: 'words.txt' },
      { type: 'readDone', file: 'words.txt' },
      { type: 'skill', name: 'material' },
      { type: 'read', file: 'other.txt' },
      { type: 'readFailed', file: 'other.txt' },
      { type: 'drawing' },
      { type: 'answer' },
    ],
  );
  const uses = logger.at('info').filter((e) => ['skill.loaded', 'file.read'].includes(e.event));
  assert.deepEqual(
    uses.map((e) => [e.event, e.fields?.ok]),
    [
      ['file.read', true],
      ['skill.loaded', true],
      ['file.read', false],
    ],
  );
  assert.ok(!JSON.stringify(uses).includes('words.txt'));
});

test('every tool Ibis did not give ends the process at once and is logged by its type only', unixOnly, async () => {
  const forbidden = [
    { type: 'commandExecution', command: 'cat secret-place' },
    { type: 'fileChange' },
    { type: 'webSearch', query: 'secret-place' },
    { type: 'imageView' },
    { type: 'imageGeneration' },
    { type: 'collabAgentToolCall' },
    { type: 'subAgentActivity' },
    { type: 'hookPrompt' },
    { type: 'aToolOfTomorrow' },
    { type: 'mcpToolCall', server: 'someone-else' },
    { type: 'dynamicToolCall', tool: 'other' },
  ];
  await Promise.all(
    forbidden.map(async (item) => {
      const { reply, logger, fake } = await heard({
        turns: [[codexItem({ id: 'x', ...item }, false), { wait: 20_000 }]],
      });
      assert.equal(!reply.ok && reply.kind, 'failed', item.type);
      const [warning] = logger.at('warn').filter((e) => e.event === 'tool.forbidden');
      assert.equal(warning.fields?.item, item.type);
      assert.ok(!JSON.stringify(logger.entries).includes('secret-place'));
      assert.ok(await emptied(fake.tmp), item.type);
    }),
  );
});

test('a request of Codex for anything but the file tool is answered with an error', unixOnly, async () => {
  const { fake, reply } = await heard({
    turns: [[{ request: 'item/commandExecution/requestApproval', params: {} }, ...codexTurn('Hello.')]],
  });
  assert.equal(reply.ok, true);
  assert.ok(fake.received().some((m) => /not available/.test(m.error?.message ?? '')));
});

test('a call is refused before a process starts: web, no sandbox, no program, no login', unixOnly, async () => {
  const refused: [string, AgentTask, Partial<CodexRuntime>, string | undefined][] = [
    ['web', { ...TASK, access: { web: true, skills: true } }, {}, undefined],
    ['no sandbox', TASK, { confine: null }, undefined],
    ['no program', TASK, { program: () => null }, 'notFound'],
    ['no login', TASK, { loginHome: '/no/such/home' }, 'notLoggedIn'],
  ];
  for (const [name, task, runtime, setup] of refused) {
    const { agent, fake } = setUp(OK, runtime);
    const reply = await agent.ask(task);
    assert.deepEqual([reply.ok, !reply.ok && reply.setup], [false, setup], name);
    assert.deepEqual([fake.received(), fs.readdirSync(fake.tmp)], [[], []], name);
  }
});

test(
  'the episode folder is gone after success, error, time limit and cancel, and the login stays',
  unixOnly,
  async () => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 100);
    const ends: [string, CodexScript, Partial<AgentTask>][] = [
      ['success', OK, {}],
      ['error', { turns: [[{ stderr: 'broken' }, { exit: 3 }]] }, {}],
      ['time limit', { silent: true }, { timeLimitMs: 100 }],
      ['cancel', { silent: true }, { signal: stop.signal }],
    ];
    await Promise.all(
      ends.map(async ([name, script, more]) => {
        const { agent, fake } = setUp(script);
        await agent.ask({ ...TASK, ...more });
        assert.ok(await emptied(fake.tmp), name);
        assert.ok(fs.existsSync(path.join(fake.loginHome, 'auth.json')), name);
      }),
    );
  },
);

test('a process that ends in a turn is failed with its message, without addresses and accounts', unixOnly, async () => {
  const { reply, logger } = await heard({
    turns: [[{ stderr: 'see https://example.org/auth?code=4711 as kim@example.org' }, { exit: 1 }]],
  });
  assert.equal(!reply.ok && reply.error, 'see <url> as <email>');
  assert.doesNotMatch(JSON.stringify(logger.entries), /4711|kim@/);
});

test('a refused start and a refused turn are failed with the message of Codex', unixOnly, async () => {
  for (const script of [{ startError: 'MCP server ibis failed' }, { turnError: 'MCP server ibis failed' }]) {
    const { reply } = await heard(script);
    assert.deepEqual(reply, { ok: false, kind: 'failed', error: 'MCP server ibis failed' });
  }
});

test('without a chosen model Codex gets none and takes the default of the account', unixOnly, async () => {
  const { agent, sent, logger } = setUp(OK, {}, true, {});
  assert.deepEqual(await agent.ask(TASK), { ok: true, text: 'Hello.' });
  assert.ok(!('model' in sent('thread/start')[0].params!));
  const end = logger.at('info').at(-1)!.fields!;
  assert.deepEqual([end.model, end.resolvedModel], ['default', 'gpt-6-luna']);
});

test('a model the account does not have fails with the reason in the log', unixOnly, async () => {
  const { agent, logger } = setUp(OK, {}, true, { model: 'gpt-unknown' });
  const reply = await agent.ask(TASK);
  assert.equal(!reply.ok && reply.kind, 'failed');
  const end = logger.at('warn').find((e) => e.event === 'call.finished')!;
  assert.match(String(end.fields!.reason), /'gpt-unknown' model is not supported/);
});

test('a schema is sent in the strict form, and an answer that is no JSON is failed', unixOnly, async () => {
  const schema = { type: 'object', properties: { word: { type: 'string' } } };
  const { reply, sent } = await heard(OK, { schema });
  assert.equal(reply.ok, false);
  assert.deepEqual(sent('turn/start')[0].params!.outputSchema, {
    ...schema,
    required: ['word'],
    additionalProperties: false,
  });
});

test("a job's own effort wins over the settings", unixOnly, async () => {
  const efforts = [];
  for (const effort of [undefined, 'normal'] as const) {
    const { sent } = await heard(OK, { effort });
    efforts.push(sent('turn/start')[0].params!.effort);
  }
  assert.deepEqual(efforts, ['low', 'medium']);
});

test('an error that Codex tries again does not end the turn', unixOnly, async () => {
  const again = { notify: 'error', params: { willRetry: true, error: { message: 'Reconnecting' } } };
  const { reply } = await heard({ turns: [[again, ...codexTurn('Hello.')]] });
  assert.deepEqual(reply, { ok: true, text: 'Hello.' });
});

test('a nearly used-up quota is a warning once per call, with its reset', unixOnly, async () => {
  const { events, logger } = await heard({
    turns: [
      [codexLimits([20], [89]), codexLimits([20], [91, RESET_S]), codexLimits([95], [92]), ...codexTurn('Hello.')],
    ],
  });
  assert.deepEqual(
    events.filter((e) => e.type === 'limit'),
    [{ type: 'limit', level: 'warning', resetsAt: isoOf(RESET_S) }],
  );
  assert.equal(logger.at('warn').filter((e) => e.event === 'call.limit').length, 1);
});

const USED_UP = codexFailed('Used up', 'usageLimitExceeded');
const limitsOf = (rateLimits: object): CodexStep => ({
  notify: 'account/rateLimits/updated',
  params: { rateLimits },
});

test('a used-up quota names the latest reset of the full windows, or none', unixOnly, async () => {
  const cases: [CodexStep[], string | undefined][] = [
    [[codexLimits([100, RESET_S]), USED_UP], isoOf(RESET_S)],
    [[codexLimits([100, RESET_S], [100, RESET_S + 600]), USED_UP], isoOf(RESET_S + 600)],
    [[codexLimits([100, RESET_S], [50, RESET_S + 600]), USED_UP], isoOf(RESET_S)],
    [[USED_UP], undefined],
    [[codexFailed('Spent', 'projectSpendLimitExceeded')], undefined],
  ];
  for (const [turn, resetsAt] of cases) {
    const { reply } = await heard({ turns: [turn] });
    assert.deepEqual([!reply.ok && reply.kind, !reply.ok && reply.resetsAt], ['exhausted', resetsAt]);
  }
});

test('a sparse update keeps the values it does not name', unixOnly, async () => {
  const sparse = limitsOf({ limitId: 'codex', primary: null, secondary: { usedPercent: 10 } });
  const { reply } = await heard({ turns: [[codexLimits([100, RESET_S], [100, RESET_S + 600]), sparse, USED_UP]] });
  assert.equal(!reply.ok && reply.resetsAt, isoOf(RESET_S));
});

test('with several full quotas the earliest reset counts, in the warning and at the end', unixOnly, async () => {
  const week = { usedPercent: 100, resetsAt: RESET_S + 600_000 };
  const other = limitsOf({ limitId: 'other', primary: { usedPercent: 100, resetsAt: RESET_S }, secondary: week });
  const first = codexLimits([100, RESET_S], [100, RESET_S + 600]);
  const { reply } = await heard({ turns: [[first, other, USED_UP]] });
  assert.equal(!reply.ok && reply.resetsAt, isoOf(RESET_S + 600));
  const { events } = await heard({ turns: [[other, first, USED_UP]] });
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'limit' ? [[e.level, e.resetsAt]] : [])),
    [
      ['warning', isoOf(RESET_S + 600_000)],
      ['exhausted', isoOf(RESET_S + 600)],
    ],
  );
});

test('a short rate limit is no used-up quota', unixOnly, async () => {
  const { reply } = await heard({ turns: [[codexFailed('Rate limit reached', 'rateLimitExceeded')]] });
  assert.equal(!reply.ok && reply.kind, 'failed');
});

function talk(script: CodexScript, runtime: Partial<CodexRuntime> = {}) {
  const world = setUp(script, runtime);
  const events: AgentEvent[] = [];
  let turnEnded: () => void = () => {};
  let over = false;
  const session = world.agent.converse({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'Talk.',
    appTools: APP_TOOLS,
    recap: () => '',
    onEvent: (e) => {
      events.push(e);
      if (e.type !== 'done' && e.type !== 'error') return;
      over = e.ended;
      turnEnded();
    },
  });
  const end = () => (over ? Promise.resolve() : new Promise<void>((resolve) => (turnEnded = resolve)));
  return { ...world, events, session, end };
}

test('a text sent into an open turn waits for its end', unixOnly, async () => {
  const slow = [{ wait: 200 }, ...codexTurn('One.', 'a')];
  const { session, end, events, sent } = talk({ turns: [slow, codexTurn('Two.', 'b')] });
  session.send('1');
  session.send('2');
  await end();
  assert.equal(sent('turn/start').length, 1);
  await end();
  session.close();
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'text' ? [e.text] : [])),
    ['One.', 'Two.'],
  );
});

test('each turn reports its own tokens', unixOnly, async () => {
  const turn = (id: string, ...used: [number, number]) => [...codexAnswer('Hm.', id), codexUsage(...used), codexDone];
  const { session, end, events } = talk({ turns: [turn('a', 10, 2), turn('b', 25, 5)] });
  for (const text of ['1', '2']) {
    session.send(text);
    await end();
  }
  session.close();
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'usage' && e.inputTokens ? [[e.inputTokens, e.outputTokens]] : [])),
    [
      [10, 2],
      [15, 3],
    ],
  );
});

test('a quiet turn ends the conversation, a running app tool and the time between turns do not', unixOnly, async () => {
  const quietLimitMs = 1_500;
  const tool = { type: 'mcpToolCall', id: 't', server: 'ibis', tool: 'show_task' };
  const working = [codexItem(tool, false), { wait: quietLimitMs + 500 }, codexItem({ ...tool, status: 'completed' })];
  const { session, end, events, fake } = talk(
    { turns: [[...working, ...codexTurn('One.')], [{ wait: 20_000 }]] },
    { quietLimitMs },
  );
  session.send('1');
  await end();
  await new Promise((resolve) => setTimeout(resolve, quietLimitMs + 500));
  session.send('2');
  await end();
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'error' ? [[e.kind, e.ended]] : e.type === 'done' ? [['done', e.ended]] : [])),
    [
      ['done', false],
      ['timeout', true],
    ],
  );
  assert.ok(await emptied(fake.tmp));
});

test('a failed turn and the end of a conversation are in the log with their reason', unixOnly, async () => {
  const { session, end, logger } = talk({ turns: [[codexFailed('Overloaded')], [{ stderr: 'broken' }, { exit: 3 }]] });
  for (const text of ['1', '2']) {
    session.send(text);
    await end();
  }
  assert.deepEqual(
    logger.at('warn').map((e) => [e.event, e.fields!.reason]),
    [
      ['turn.finished', 'Overloaded'],
      ['call.finished', 'broken'],
    ],
  );
});

test('a conversation whose process ends reports it once', unixOnly, async () => {
  const { session, end, events } = talk({ turns: [[{ exit: 0 }]] });
  session.send('1');
  await end();
  await new Promise((resolve) => setTimeout(resolve, 100));
  const ends = events.filter((e) => e.type === 'error');
  assert.deepEqual(
    ends.map((e) => [e.kind, e.ended]),
    [['failed', true]],
  );
});

test('the web is no capability, and limits are reported before they are reached', () => {
  const { capabilities } = new CodexAgent();
  assert.deepEqual([capabilities.web, capabilities.limitEvents], [false, true]);
});
