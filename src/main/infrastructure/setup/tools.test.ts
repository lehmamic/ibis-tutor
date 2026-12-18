import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGY_PATH, CLAUDE_PATH, fakeComputer, toolOf } from '../../../../test/fakes/setupComputer.ts';
import type { ToolsView } from '../../../shared/views/setup.ts';
import { ANTIGRAVITY_INSTALL } from '../agents/antigravity/AntigravityAgentSetup.ts';
import { CLAUDE_INSTALL } from '../agents/claude/ClaudeAgentSetup.ts';
import { CODEX_INSTALL } from '../agents/codex/CodexAgentSetup.ts';
import { AgentLimits } from '../agents/roster/AgentLimits.ts';
import type { ToolsEngine } from './setupEngine.ts';
import { createTools } from './tools.ts';

function detected(view: ToolsView) {
  const { state, version, account, loginUnknown, path } = toolOf(view, 'claude');
  return JSON.parse(JSON.stringify({ state, version, account, loginUnknown, path }));
}

test('not installed: the check says missing', async () => {
  const { tools } = await fakeComputer();
  assert.equal(detected(tools.view()).state, 'checking');
  const v = await tools.check();
  assert.deepEqual(detected(v), { state: 'missing' });
  assert.equal(toolOf(v, 'claude').installCommand, CLAUDE_INSTALL.unix);
  assert.equal(v.terminal, true);
});

test('installed and logged out, then logged in: version, account and where Claude Code is', async () => {
  const { tools, state } = await fakeComputer();
  state.installed = true;
  assert.deepEqual(detected(await tools.check()), { state: 'loggedOut', version: '2.1.50', path: CLAUDE_PATH });
  state.loggedIn = true;
  assert.deepEqual(detected(await tools.check()), {
    state: 'ready',
    version: '2.1.50',
    account: 'eltern@example.com',
    path: CLAUDE_PATH,
  });
});

test('an old Claude Code without «auth status»: Ibis just tries (ready, login unknown)', async () => {
  const { tools, state } = await fakeComputer();
  state.installed = true;
  state.statusOut = "error: unknown command 'auth'";
  assert.deepEqual(detected(await tools.check()), {
    state: 'ready',
    version: '2.1.50',
    loginUnknown: true,
    path: CLAUDE_PATH,
  });
});

test('two checks at the same time share one', async () => {
  const { tools } = await fakeComputer();
  const [a, b] = [tools.check(), tools.check()];
  assert.equal(a, b);
  await a;
});

test('install runs the official installer, adds ~/.local/bin to PATH and checks again', async () => {
  const { tools, state, started, paths, last } = await fakeComputer();
  await tools.check();
  const v = tools.install('claude');
  assert.equal(v.job?.kind, 'install');
  assert.equal(v.job?.running, true);
  assert.deepEqual(
    [started[0].cmd, ...started[0].args],
    ['/bin/bash', '-c', `set -o pipefail; ${CLAUDE_INSTALL.unix}`],
  );
  started[0].output('\x1b[32mInstalling Claude Code…\x1b[0m\r\n');
  assert.equal(last().job?.output, 'Installing Claude Code…\n');
  assert.throws(() => tools.install('claude'), /läuft schon/);
  state.installed = true;
  await started[0].exit(0);
  assert.match(paths[0], /\.local[\\/]bin$/);
  assert.equal(last().job?.running, false);
  assert.equal(last().job?.ok, true);
  assert.equal(detected(last()).state, 'loggedOut');
});

test('a failed install says what to check', async () => {
  const { tools, started, last } = await fakeComputer();
  tools.install('claude');
  await started[0].exit(1);
  assert.equal(last().job?.ok, false);
  assert.match(last().job!.error!, /installFailed/);
});

test('on Windows the PowerShell installer runs, and there is no Terminal button', async () => {
  const { tools, started } = await fakeComputer('win32');
  const v = tools.install('claude');
  assert.equal(started[0].cmd, 'powershell.exe');
  assert.equal(started[0].args.at(-1), CLAUDE_INSTALL.windows);
  assert.equal(v.terminal, false);
  await assert.rejects(tools.terminal('claude', 'install'), /nur auf dem Mac/);
});

test('login: shows the page link, takes a pasted code, and is ready when Claude says so', async () => {
  const { tools, state, started, opened, last } = await fakeComputer();
  state.installed = true;
  await tools.check();
  tools.login('claude', false);
  assert.deepEqual([started[0].cmd, ...started[0].args], ['claude', 'auth', 'login']);
  started[0].output(
    "Opening browser to sign in…\nIf the browser didn't open, visit:\n\x1b]8;;https://claude.ai/oauth/authorize?code=true&state=abc\x07https://claude.ai/oauth/authorize?code=true&state=abc\x1b]8;;\x07\nPaste code here if prompted > ",
  );
  assert.equal(last().job?.url, 'https://claude.ai/oauth/authorize?code=true&state=abc');
  assert.equal(last().job?.codeWanted, true);
  tools.openLoginPage();
  assert.deepEqual(opened, ['https://claude.ai/oauth/authorize?code=true&state=abc']);
  assert.throws(() => tools.sendCode('bad code; rm -rf'), /nicht richtig/);
  tools.sendCode('  abc-123#xyz  ');
  assert.deepEqual(started[0].written, ['abc-123#xyz\n']);
  state.loggedIn = true;
  await started[0].exit(0);
  assert.equal(last().job?.ok, true);
  assert.equal(detected(last()).state, 'ready');
});

test('login needs Claude Code first, and a login that did not arrive says so', async () => {
  const { tools, state, started, last } = await fakeComputer();
  await tools.check();
  assert.throws(() => tools.login('claude', false), /Zuerst Claude Code installieren/);
  state.installed = true;
  await tools.check();
  tools.login('claude', false);
  await started[0].exit(0);
  assert.equal(last().job?.ok, false);
  assert.match(last().job!.error!, /loginNotArrived/);
});

test('cancel stops the running job; a late end changes nothing', async () => {
  const { tools, state, started, last } = await fakeComputer();
  state.installed = true;
  await tools.check();
  tools.login('claude', false);
  tools.cancel();
  assert.equal(started[0].killed, true);
  assert.equal(last().job?.running, false);
  assert.equal(last().job?.error, 'cancelled');
  state.loggedIn = true;
  await started[0].exit(0);
  assert.equal(last().job?.error, 'cancelled');
  assert.throws(() => tools.sendCode('abcdef'), /keine Anmeldung/);
});

test('the Terminal gets the installer or the login command', async () => {
  const { tools, terminal } = await fakeComputer();
  await tools.terminal('claude', 'install');
  await tools.terminal('claude', 'login');
  assert.deepEqual(terminal, [CLAUDE_INSTALL.unix, 'claude auth login']);
});

test('onChange hears every view (index.ts restarts Ibis when Claude becomes ready)', async () => {
  const { tools, state } = await fakeComputer();
  const seen: string[] = [];
  tools.onChange((v) => seen.push(detected(v).state));
  state.installed = true;
  state.loggedIn = true;
  await tools.check();
  assert.deepEqual(seen, ['ready']);
});

test('a job that ends while an older check runs gets a fresh check, not the old answer', async () => {
  const { tools, state, started, last } = await fakeComputer();
  await tools.check();
  tools.install('claude');
  const old = tools.check();
  state.installed = true;
  state.loggedIn = true;
  await started[0].exit(0);
  await old;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(last().job?.ok, true);
  assert.equal(detected(last()).state, 'ready');
});

test('the macOS install fails when the download fails (pipefail), not only when bash does', async () => {
  const { tools, started } = await fakeComputer();
  await tools.check();
  tools.install('claude');
  assert.match(started[0].args[1], /^set -o pipefail; curl /);
});

test('the agents are found with their state, the order follows the settings, and the ready one is proposed', async () => {
  const { tools, state } = await fakeComputer('darwin', ['claude', 'antigravity']);
  state.order = [
    { id: 'antigravity', enabled: true },
    { id: 'claude', enabled: true },
  ];
  state.installed = true;
  state.agy = { version: '1.6.0', loggedIn: true };
  const v = await tools.check();
  assert.deepEqual(
    v.agents.map((a) => [a.id, a.state, a.version, a.path, a.runnable]),
    [
      ['antigravity', 'ready', '1.6.0', AGY_PATH, true],
      ['claude', 'loggedOut', '2.1.50', CLAUDE_PATH, true],
      ['codex', 'missing', undefined, undefined, false],
    ],
  );
  assert.equal(v.proposed, 'antigravity');
  assert.equal(v.active, 'antigravity');
  state.agy.loggedIn = false;
  state.loggedIn = true;
  assert.equal((await tools.check()).active, 'claude');
});

test('an agent without an adapter is shown, but never active, proposed or tested', async () => {
  const { tools, state } = await fakeComputer();
  state.order = [
    { id: 'antigravity', enabled: true },
    { id: 'claude', enabled: true },
  ];
  state.agy = { version: '1.6.0', loggedIn: true };
  const v = await tools.check();
  assert.equal(toolOf(v, 'antigravity').runnable, false);
  assert.equal(v.active, 'claude');
  assert.equal(v.proposed, 'claude');
  await assert.rejects(tools.testCall('antigravity'), /noch nicht mit Antigravity/);
  assert.equal((await tools.testCall('claude')).ok, true);
});

test('Antigravity logs in in its own home, installs in the home of the user', async () => {
  const { tools, state, started, agyHome, agyEnvs, terminal, last } = await fakeComputer();
  tools.install('antigravity');
  assert.deepEqual(started[0].args, ['-c', `set -o pipefail; ${ANTIGRAVITY_INSTALL.unix}`]);
  assert.equal(started[0].env, undefined);
  state.agy = { version: '1.6.0', loggedIn: false };
  await started[0].exit(0);
  assert.equal(last().job?.ok, true);
  tools.login('antigravity', false);
  assert.deepEqual([started[1].cmd, ...started[1].args], ['agy', 'login']);
  const env = { HOME: agyHome, AGY_CLI_FORCE_FILE_TOKEN_STORAGE: 'true' };
  assert.deepEqual(started[1].env, env);
  state.agy.loggedIn = true;
  await started[1].exit(0);
  assert.equal(toolOf(last(), 'antigravity').state, 'ready');
  for (const used of agyEnvs) assert.deepEqual(used, env);
  await tools.terminal('antigravity', 'login');
  assert.deepEqual(terminal, [`HOME='${agyHome}' AGY_CLI_FORCE_FILE_TOKEN_STORAGE='true' agy login`]);
});

test('first start: when only Codex is logged in, Codex is proposed', async () => {
  const { tools, state } = await fakeComputer('darwin', ['claude', 'antigravity', 'codex']);
  Object.assign(state, { installed: true, agy: { version: '1.6.0', loggedIn: false } });
  state.codex = { version: '0.179.0', loggedIn: true };
  const v = await tools.check();
  assert.deepEqual([v.proposed, toolOf(v, 'codex').state, toolOf(v, 'codex').hasUsage], ['codex', 'ready', true]);
});

test('Codex logs in in its own home, installs and updates itself', async () => {
  const { tools, state, started, opened, codexHome, terminal, last } = await fakeComputer();
  tools.install('codex');
  assert.deepEqual(started[0].args, ['-c', `set -o pipefail; ${CODEX_INSTALL.unix}`]);
  state.codex = { version: '0.178.0', loggedIn: false };
  await started[0].exit(0);
  assert.equal(toolOf(last(), 'codex').state, 'tooOld');
  tools.update('codex');
  assert.deepEqual([started[1].cmd, ...started[1].args], ['codex', 'update']);
  state.codex.version = '0.179.0';
  await started[1].exit(0);
  tools.login('codex', false);
  assert.deepEqual([started[2].cmd, ...started[2].args], ['codex', 'login']);
  assert.deepEqual(started[2].env, { CODEX_HOME: codexHome });
  started[2].output('Server on http://localhost:1455.\nOpen https://auth.openai.com/oauth/authorize?x=1\n');
  assert.equal(last().job?.codeWanted, false);
  tools.openLoginPage();
  assert.deepEqual(opened, ['https://auth.openai.com/oauth/authorize?x=1']);
  state.codex.loggedIn = true;
  await started[2].exit(0);
  assert.equal(toolOf(last(), 'codex').state, 'ready');
  await tools.terminal('codex', 'login');
  assert.deepEqual(terminal, [`CODEX_HOME='${codexHome}' codex login`]);
});

test('Antigravity with a code: the link of Google, the code or the whole callback address', async () => {
  const { tools, state, started, opened, last } = await fakeComputer();
  state.agy = { version: '1.6.0', loggedIn: false };
  await tools.check();
  tools.login('antigravity', true);
  assert.deepEqual(started[0].args, ['login', '--no-browser']);
  started[0].output('Open this URL:\n\n  https://accounts.google.com.evil.example/o/oauth2/auth?x=1\n');
  assert.throws(() => tools.openLoginPage(), /keinen Link/);
  started[0].output(
    '  https://accounts.google.com/o/oauth2/auth?x=1\n\nPaste the authorization code (or full callback URL):',
  );
  assert.equal(last().job?.codeWanted, true);
  tools.openLoginPage();
  assert.deepEqual(opened, ['https://accounts.google.com/o/oauth2/auth?x=1']);
  assert.throws(() => tools.sendCode('https://evil.example/oauth-callback?code=1234'), /nicht richtig/);
  assert.throws(() => tools.sendCode('abcd\nrm -rf /'), /nicht richtig/);
  tools.sendCode('https://antigravity.google/oauth-callback?state=ab&code=4%2F0Ab-c');
  tools.sendCode('4/0Ab-c_d');
  assert.deepEqual(started[0].written, [
    'https://antigravity.google/oauth-callback?state=ab&code=4%2F0Ab-c\n',
    '4/0Ab-c_d\n',
  ]);
});

test('one job at a time, across the agents and Python', async () => {
  const { tools, state } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  tools.install('claude');
  assert.throws(() => tools.install('antigravity'), /läuft schon/);
  await assert.rejects(tools.python.install(), /läuft schon/);
  tools.cancel();
  tools.install('antigravity');
});

test('an agent that is too old is updated by its own command; one that stays too old says so', async () => {
  const { tools, state, started, last } = await fakeComputer();
  assert.throws(() => tools.update('nobody' as 'claude'), /No setup/);
  state.agy = { version: '1.5.27', loggedIn: true };
  assert.equal(toolOf(await tools.check(), 'antigravity').state, 'tooOld');
  tools.update('antigravity');
  assert.deepEqual([started[0].cmd, ...started[0].args], ['agy', 'update']);
  await started[0].exit(0);
  assert.equal(last().job?.error, 'stillTooOld');
  tools.update('antigravity');
  state.agy.version = '1.6.0';
  await started[1].exit(0);
  assert.equal(last().job?.ok, true);
});

test('changed settings are told at once: the active agent follows them', async () => {
  const { tools, state, last } = await fakeComputer('darwin', ['claude', 'antigravity']);
  Object.assign(state, { installed: true, loggedIn: true, agy: { version: '1.6.0', loggedIn: true } });
  assert.equal((await tools.check()).active, 'claude');
  state.order = [{ id: 'antigravity', enabled: true }];
  tools.agentsChanged();
  assert.equal(last().active, 'antigravity');
  assert.equal(tools.activeAgent(), 'antigravity');
});

test('IBIS_TOOLS_FAKE shows states without asking a real agent; a plain value means Claude', async () => {
  const engine = {
    platform: 'darwin',
    run: () => {
      throw new Error('must not run');
    },
  } as unknown as ToolsEngine;
  const { claudeAgentSetup } = await import('../agents/claude/ClaudeAgentSetup.ts');
  const { antigravityAgentSetup } = await import('../agents/antigravity/AntigravityAgentSetup.ts');
  const states = async (fake: string) => {
    const tools = createTools({
      engine,
      push: () => {},
      python: { venv: '/nowhere', requirements: async () => [] },
      setups: [claudeAgentSetup({}, engine), antigravityAgentSetup({ programs: engine, home: '/nowhere' })],
      adapters: {},
      order: () => [
        { id: 'claude', enabled: true },
        { id: 'antigravity', enabled: false },
      ],
      fake,
      limits: new AgentLimits(),
      pythonFake: 'noPackages',
    });
    const v = await tools.check();
    assert.equal(v.python.state, 'noPackages');
    return v.agents.map((a) => a.state);
  };
  assert.deepEqual(await states('loggedOut'), ['loggedOut', 'missing']);
  assert.deepEqual(await states('claude=tooOld,antigravity=ready'), ['tooOld', 'ready']);
  assert.deepEqual(await states('antigravity=loggedOut'), ['missing', 'loggedOut']);
});

async function bothReady() {
  const computer = await fakeComputer('darwin', ['claude', 'antigravity']);
  Object.assign(computer.state, {
    installed: true,
    loggedIn: true,
    agy: { version: '1.6.0', loggedIn: true },
    order: [
      { id: 'claude', enabled: true },
      { id: 'antigravity', enabled: true },
    ],
  });
  await computer.tools.check();
  return computer;
}

test('a used-up quota is shown at once: the next agent is active, and with none left the view says until when', async () => {
  const { limits, last } = await bothReady();
  const until = limits.lock('claude');
  assert.equal(last().active, 'antigravity');
  assert.deepEqual(toolOf(last(), 'claude').limit, { level: 'exhausted', resetsAt: until });
  assert.equal(last().usedUpUntil, undefined);
  limits.lock('antigravity');
  assert.equal(last().active, 'claude');
  assert.equal(last().usedUpUntil, until);
  limits.clear('claude');
  assert.deepEqual([last().active, last().usedUpUntil], ['claude', undefined]);
});

test('a test call locks an agent that is used up and opens one that answers', async () => {
  const { tools, limits, answer } = await bothReady();
  const resetsAt = new Date(Date.now() + 3_600_000).toISOString();
  answer.reply = { ok: false, kind: 'exhausted', error: 'limit', resetsAt };
  const result = await tools.testCall('claude');
  assert.deepEqual([!result.ok && result.reason, result.limit], ['exhausted', { level: 'exhausted', resetsAt }]);
  assert.equal(limits.lockedUntil('claude'), resetsAt);
  answer.reply = { ok: true, text: 'OK' };
  await tools.testCall('claude');
  assert.equal(limits.lockedUntil('claude'), undefined);
});

test('a finished login opens an agent that was used up: it may be another account', async () => {
  const { tools, limits, started } = await bothReady();
  limits.lock('claude');
  tools.login('claude', false);
  await started[0].exit(0);
  assert.equal(limits.lockedUntil('claude'), undefined);
});
