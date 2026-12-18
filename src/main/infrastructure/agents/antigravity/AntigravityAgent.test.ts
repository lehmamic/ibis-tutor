import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { fakeAgy, openConfine } from '../../../../../test/fakes/fakeAgy.ts';
import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { useTempIbisHome } from '../../../../../test/helpers/tempIbisHome.ts';
import type { AgentEvent, AgentTask } from '../../../application/abstractions/IAgent.ts';
import type { AgyRuntime } from './agyRun.ts';
import type { SandboxFolders } from './agySandbox.ts';
import { LOGIN_MARKER, LOGIN_TOKEN } from './antigravityHome.ts';

await useTempIbisHome('ibis-antigravity-');
const { AntigravityAgent } = await import('./AntigravityAgent.ts');
const { kidFolder } = await import('../../persistence/storage.ts');

const unixOnly = { skip: process.platform === 'win32' };
const folder = kidFolder('kim');
fs.mkdirSync(folder, { recursive: true });
const TASK: AgentTask = { kind: 'test', instructions: 'Answer.', prompt: 'hi', folder };
const APP_TOOLS = { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'episode-1' };
const result = (fields: object) => `printf '%s\\n' '${JSON.stringify({ event: 'result', result: fields })}'`;

function setUp(script: Parameters<typeof fakeAgy>[0], runtime: Partial<AgyRuntime> = {}, skillScripts = true) {
  const fake = fakeAgy(script);
  const logger = new MemoryLogger();
  const calls: { args: string[]; folders: SandboxFolders; agentFile: string }[] = [];
  const agent = new AntigravityAgent({
    call: () => ({ model: 'gemini-4-hydrogen', effort: 'low' }),
    skillScripts: () => skillScripts,
    runtime: {
      program: () => fake.program,
      confine: (program, folders, args) => {
        const file = path.join(folders.episode, 'workspace', '.agents', 'plugins', 'ibis', 'agents', 'ibis-tutor.md');
        calls.push({ args, folders, agentFile: fs.readFileSync(file, 'utf8') });
        return openConfine(program, folders, args);
      },
      loginHome: fake.loginHome,
      tmp: fake.tmp,
      logger,
      ...runtime,
    },
  });
  return { agent, fake, logger, calls };
}

async function emptied(tmp: string): Promise<boolean> {
  const until = Date.now() + 5_000;
  while (fs.readdirSync(tmp).length && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
  return !fs.readdirSync(tmp).length;
}

test('without a schema the answer is the text of the last step', unixOnly, async () => {
  const { agent } = setUp((fixture) => fixture('picture'));
  assert.deepEqual(await agent.ask(TASK), { ok: true, text: 'Task 1: 13, task 2: 5\n' });
});

test('a schema without structured output is failed', unixOnly, async () => {
  const { agent } = setUp((fixture) => fixture('picture'));
  const reply = await agent.ask({ ...TASK, schema: { type: 'object' } });
  assert.equal(reply.ok, false);
});

test("a job's own effort wins over the settings", unixOnly, async () => {
  const { agent, calls } = setUp((fixture) => fixture('picture'));
  await agent.ask(TASK);
  await agent.ask({ ...TASK, effort: 'normal' });
  assert.deepEqual(
    calls.map(({ args }) => args[args.indexOf('--effort') + 1]),
    ['low', 'medium'],
  );
});

test("only a job that reads files gets the child's folder", unixOnly, async () => {
  const { agent, calls } = setUp((fixture) => fixture('picture'));
  await agent.ask({ ...TASK, access: { skills: true } });
  await agent.ask({ ...TASK, access: { readFiles: true } });
  assert.deepEqual(
    calls.map(({ folders }) => folders.kid),
    [undefined, fs.realpathSync(folder)],
  );
});

test('without ready skill scripts the agent is not told about them', unixOnly, async () => {
  const access = { skills: true, skillScripts: true, appTools: APP_TOOLS };
  for (const ready of [true, false]) {
    const { agent, calls } = setUp((fixture) => fixture('picture'), {}, ready);
    await agent.ask({ ...TASK, access });
    assert.equal(calls[0].agentFile.includes('run_skill_script'), ready);
  }
});

test('a call is refused before a process starts: web, no sandbox, no program, no login', unixOnly, async () => {
  const refused: [string, AgentTask, Partial<AgyRuntime>, string | undefined][] = [
    ['web', { ...TASK, access: { web: true, skills: true } }, {}, undefined],
    ['no sandbox', TASK, { confine: null }, undefined],
    ['no program', TASK, { program: () => null }, 'notFound'],
    ['no login', TASK, { loginHome: '/no/such/home' }, 'notLoggedIn'],
  ];
  for (const [name, task, runtime, setup] of refused) {
    const { agent, calls, fake } = setUp((fixture) => fixture('picture'), runtime);
    const reply = await agent.ask(task);
    assert.deepEqual([reply.ok, !reply.ok && reply.setup], [false, setup], name);
    assert.equal(calls.length, 0, name);
    assert.deepEqual(fs.readdirSync(fake.tmp), [], name);
  }
});

test('the episode folder is gone after success, error, time limit and cancel', unixOnly, async () => {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 100);
  const ends: [string, Parameters<typeof fakeAgy>[0], Partial<AgentTask>][] = [
    ['success', (fixture) => fixture('picture'), {}],
    ['error', () => 'exit 3', {}],
    ['time limit', () => 'exec sleep 20', { timeLimitMs: 100 }],
    ['cancel', () => 'exec sleep 20', { signal: stop.signal }],
  ];
  await Promise.all(
    ends.map(async ([name, script, more]) => {
      const { agent, fake, calls } = setUp(script);
      await agent.ask({ ...TASK, ...more });
      assert.equal(calls.length, 1, name);
      assert.ok(await emptied(fake.tmp), name);
    }),
  );
});

test('reading the login file ends the call at once and is logged without the path', unixOnly, async () => {
  const { agent, fake, logger } = setUp(
    () =>
      `printf '%s\\n' "{\\"event\\":\\"step_update\\",\\"step_update\\":{\\"step_index\\":1,\\"state\\":\\"ACTIVE\\",\\"step_type\\":\\"tool\\",\\"tool_name\\":\\"read_file\\",\\"tool_info\\":{\\"parameters\\":{\\"Path\\":\\"$HOME/${LOGIN_TOKEN}\\"}}}}"\nexec sleep 20`,
  );
  const started = Date.now();
  const reply = await agent.ask({ ...TASK, access: { readFiles: true } });
  assert.equal(reply.ok, false);
  assert.ok(Date.now() - started < 5_000);
  assert.ok(logger.at('warn').some((e) => e.event === 'login.read.stopped'));
  assert.ok(!JSON.stringify(logger.entries).includes('oauth'));
  assert.ok(await emptied(fake.tmp));
});

test('a process that cannot start is failed, leaves no folder and logs no prompt', unixOnly, async () => {
  const { agent, fake, logger } = setUp(() => '');
  const tooLong = 'purple fox '.repeat(300_000);
  const reply = await agent.ask({ ...TASK, prompt: tooLong });
  assert.deepEqual([reply.ok, !reply.ok && reply.setup], [false, undefined]);
  assert.ok(logger.at('warn').some((e) => e.event === 'episode.start.failed' && e.fields?.code === 'E2BIG'));
  assert.ok(!logger.entries.some((e) => `${JSON.stringify(e)}${String(e.error)}`.includes('purple fox')));
  assert.ok(await emptied(fake.tmp));
});

test('a login address and an account never reach the log or the error', unixOnly, async () => {
  const { agent, logger } = setUp(
    () => "echo 'open https://example.org/auth?code=4711 as kim@example.org' >&2\nexit 1",
  );
  const seen = JSON.stringify([await agent.ask(TASK), logger.entries]);
  assert.match(seen, /<url>/);
  assert.doesNotMatch(seen, /4711|kim@/);
});

test('a used-up quota is a limit event and a warning before the error', unixOnly, async () => {
  const { agent, logger } = setUp(() => `${result({ status: 'ERROR', error: 'RESOURCE_EXHAUSTED' })}\nexit 1`);
  const events: AgentEvent[] = [];
  await agent.ask({ ...TASK, onEvent: (e) => events.push(e) });
  assert.deepEqual(
    events.slice(-2).map((e) => e.type),
    ['limit', 'error'],
  );
  assert.ok(logger.at('warn').some((e) => e.event === 'call.limit'));
  assert.equal(logger.at('warn').at(-1)!.fields!.reason, 'RESOURCE_EXHAUSTED');
});

test(
  'a turn without any sign of life ends the conversation, a quiet time between turns does not',
  unixOnly,
  async () => {
    const quietLimitMs = 2_000;
    const { agent, fake } = setUp((fixture) => `read -r a\n${fixture('turn1')}\nread -r b\nexec sleep 20`, {
      quietLimitMs,
    });
    const ends: AgentEvent[] = [];
    let ended: () => void = () => {};
    const session = agent.converse({
      kind: 'talk',
      kidId: 'kim',
      instructions: 'Talk.',
      appTools: APP_TOOLS,
      recap: () => '',
      onEvent: (e) => {
        if (e.type !== 'done' && e.type !== 'error') return;
        ends.push(e);
        ended();
      },
    });
    const turn = (text: string) =>
      new Promise<void>((resolve) => {
        ended = resolve;
        session.send(text);
      });
    await turn('One.');
    await new Promise((resolve) => setTimeout(resolve, quietLimitMs + 300));
    assert.deepEqual(ends, [{ type: 'done', ended: false }]);
    await turn('Two.');
    const last = ends.at(-1);
    assert.deepEqual(last?.type === 'error' && [last.kind, last.ended], ['timeout', true]);
    assert.ok(await emptied(fake.tmp));
  },
);

test('a conversation reports a missing login that agy prints on stdout', unixOnly, async () => {
  const { agent, logger } = setUp(() => "read -r a\necho 'authentication failed or timed out'\nexit 1");
  const error = await new Promise<AgentEvent>((resolve) => {
    const session = agent.converse({
      kind: 'talk',
      kidId: 'kim',
      instructions: 'Talk.',
      appTools: APP_TOOLS,
      recap: () => '',
      onEvent: (e) => {
        if (e.type === 'error') resolve(e);
      },
    });
    session.send('One.');
  });
  assert.deepEqual(error.type === 'error' && [error.setup, error.ended], ['notLoggedIn', true]);
  assert.equal(logger.at('warn').at(-1)!.fields!.reason, 'authentication failed or timed out');
});

test(
  'every call gets a home of its own, the login from a file and no other variable of the user',
  unixOnly,
  async () => {
    process.env.IBIS_PROBE = 'purple-fox';
    const recorded = `env > "${'$'}{0%/*}/env.txt"`;
    const asked = setUp(() => `${recorded}\n${result({ status: 'SUCCESS' })}`);
    await asked.agent.ask(TASK);
    const talked = setUp(() => `${recorded}\nread -r a\nexit 1`);
    await new Promise<void>((resolve) => {
      const session = talked.agent.converse({
        kind: 'talk',
        kidId: 'kim',
        instructions: 'Talk.',
        appTools: APP_TOOLS,
        recap: () => '',
        onEvent: (e) => {
          if (e.type === 'error') resolve();
        },
      });
      session.send('One.');
    });
    delete process.env.IBIS_PROBE;
    for (const { fake } of [asked, talked]) {
      const env = fs.readFileSync(path.join(fake.program.folder, 'env.txt'), 'utf8');
      assert.ok(!env.includes('purple-fox'));
      assert.match(env, new RegExp(`^HOME=${fake.tmp}/`, 'm'));
      assert.match(env, /^AGY_CLI_FORCE_FILE_TOKEN_STORAGE=true$/m);
    }
  },
);

test('a call gives agy the marker, also for a login of an older version without one', unixOnly, async () => {
  const { agent, fake } = setUp((fixture) => `test -f "$HOME/${LOGIN_MARKER}" || exit 1\n${fixture('picture')}`);
  assert.ok(!fs.existsSync(path.join(fake.loginHome, LOGIN_MARKER)));
  assert.equal((await agent.ask(TASK)).ok, true);
});

test('the web is no capability, and a limit is known only once it is reached', () => {
  const { capabilities } = new AntigravityAgent();
  assert.deepEqual([capabilities.web, capabilities.limitEvents], [false, false]);
});
