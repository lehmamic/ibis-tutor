import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setImmediate, setTimeout } from 'node:timers/promises';

import { findOnPath } from '../setup/findOnPath.ts';
import { antigravityAgentSetup } from './antigravity/AntigravityAgentSetup.ts';
import { LOGIN_MARKER, LOGIN_TOKEN } from './antigravity/antigravityHome.ts';
import { claudeAgentSetup } from './claude/ClaudeAgentSetup.ts';
import { codexAgentSetup } from './codex/CodexAgentSetup.ts';
import { type Programs, programs as computer, type RunResult } from './programs.ts';

type Fake = { version?: string; status?: string; exit?: number };

const script = ({ version = '', status = '', exit = 0 }: Fake) => `#!/bin/sh
echo "$HOME \${AGY_CLI_FORCE_FILE_TOKEN_STORAGE:-keychain} $*" >> "$(dirname "$0")/calls.txt"
case "$1" in
  --version) ${version ? `echo '${version}'` : 'echo "no libc" >&2; exit 127'} ;;
  models) printf 'gemini-9-pro\\tGemini 9 Pro\\n' ;;
  *) printf '%s\\n' '${status}'; exit ${exit} ;;
esac
`;

async function computerWith(name: 'claude' | 'agy' | 'codex', fake: Fake | null) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-agents-'));
  const bin = path.join(dir, 'bin');
  const home = path.join(dir, 'own-home');
  await fs.mkdir(bin);
  const file = path.join(bin, name);
  if (fake) await fs.writeFile(file, script(fake), { mode: 0o755 });
  const searchPath = `${bin}:/usr/bin:/bin`;
  const programs: Programs = {
    platform: 'darwin',
    run: (cmd, args, timeoutMs, env) =>
      computer.run(findOnPath(cmd, bin) ?? path.join(bin, cmd), args, timeoutMs, { ...env, PATH: searchPath }),
    which: (cmd) => findOnPath(cmd, bin),
  };
  const calls = async () => (await fs.readFile(path.join(bin, 'calls.txt'), 'utf8')).trim().split('\n');
  return { programs, home, file, calls };
}

const detectClaude = async (fake: Fake | null) => {
  const { programs, file } = await computerWith('claude', fake);
  return { found: await claudeAgentSetup({}, programs).detect(), file };
};
const detectAgy = async (fake: Fake | null) => {
  const { programs, home, file, calls } = await computerWith('agy', fake);
  const setup = antigravityAgentSetup({ programs, home });
  return { found: await setup.detect(), setup, home, file, calls };
};

const CODEX_ANSWERS: Record<string, Record<string, unknown>> = {
  'account/read': { account: { type: 'chatgpt', email: 'eltern@example.com' } },
  'model/list': {
    data: [
      { model: 'gpt-7-mini', displayName: 'GPT 7 mini', hidden: false },
      { model: 'gpt-7', displayName: 'GPT 7', hidden: false, isDefault: true },
    ],
  },
  'account/rateLimits/read': { rateLimits: { primary: { usedPercent: 25, windowDurationMins: 300 } } },
};
const detectCodex = async (fake: Fake | null) => {
  const { programs, home, file, calls } = await computerWith('codex', fake);
  const asked: string[] = [];
  const query = async (program: string, loginHome: string, method: string) => {
    assert.deepEqual([program, loginHome], [file, home]);
    asked.push(method);
    return CODEX_ANSWERS[method];
  };
  const setup = codexAgentSetup({ programs, home, query });
  return { found: await setup.detect(), setup, home, file, calls, asked };
};

test('Claude Code: missing, too old, logged out, ready', async () => {
  assert.deepEqual((await detectClaude(null)).found, { state: 'missing' });
  const old = await detectClaude({ version: '2.1.37 (Claude Code)', status: '{"loggedIn":true}' });
  assert.deepEqual(old.found, { state: 'tooOld', version: '2.1.37', path: old.file });
  const out = await detectClaude({ version: '2.1.38 (Claude Code)', status: '{"loggedIn":false}', exit: 1 });
  assert.deepEqual(out.found, { state: 'loggedOut', version: '2.1.38', path: out.file });
  const ready = await detectClaude({ version: '2.1.352', status: '{"loggedIn":true,"email":"eltern@example.com"}' });
  assert.deepEqual(ready.found, {
    state: 'ready',
    version: '2.1.352',
    account: 'eltern@example.com',
    path: ready.file,
  });
});

test('Antigravity: missing, too old, logged out, ready', async () => {
  assert.deepEqual((await detectAgy(null)).found, { state: 'missing' });
  const old = await detectAgy({ version: '1.5.27' });
  assert.deepEqual(old.found, { state: 'tooOld', version: '1.5.27', path: old.file });
  const out = await detectAgy({ version: '1.6.0', status: 'Error: not signed in', exit: 1 });
  assert.deepEqual(out.found, { state: 'loggedOut', version: '1.6.0', path: out.file });
  const ready = await detectAgy({ version: '1.6.0', status: 'Signed in as eltern@example.com (Google OAuth).' });
  assert.deepEqual(ready.found, {
    state: 'ready',
    version: '1.6.0',
    account: 'eltern@example.com',
    path: ready.file,
  });
});

test('Codex: missing, too old, logged out, ready; only the exit code decides', async () => {
  assert.deepEqual((await detectCodex(null)).found, { state: 'missing' });
  const old = await detectCodex({ version: 'codex-cli 0.178.9' });
  assert.deepEqual(old.found, { state: 'tooOld', version: '0.178.9', path: old.file });
  const out = await detectCodex({ version: 'codex-cli 0.179.0', status: 'Logged in', exit: 1 });
  assert.deepEqual(out.found, { state: 'loggedOut', version: '0.179.0', path: out.file });
  assert.deepEqual(out.asked, []);
  const ready = await detectCodex({ version: 'codex-cli 0.179.0', status: 'Not logged in' });
  assert.deepEqual(ready.found, { state: 'ready', version: '0.179.0', path: ready.file });
});

test('the account and the models of Codex load after the state and are there at the next look', async () => {
  const { setup, home, asked } = await detectCodex({ version: 'codex-cli 0.179.0' });
  const known = setup.defaultModel;
  assert.equal((await setup.models())[0].id, known);
  await setImmediate();
  assert.deepEqual(asked, ['account/read', 'model/list']);
  assert.deepEqual(await setup.models(), [
    { id: 'gpt-7', label: 'GPT 7', hint: '' },
    { id: 'gpt-7-mini', label: 'GPT 7 mini', hint: '' },
  ]);
  assert.equal(setup.defaultModel, 'gpt-7');
  const again = await setup.detect();
  assert.equal(again.state === 'ready' && again.account, 'eltern@example.com');
  assert.deepEqual(await setup.usage?.(), { known: true, buckets: [{ name: '5 h', remaining: 0.75 }] });
  assert.equal((await fs.stat(home)).mode & 0o777, 0o700);
});

test('a question Codex does not answer keeps the known models and an unknown quota', async () => {
  const { programs, home } = await computerWith('codex', { version: 'codex-cli 0.179.0' });
  const setup = codexAgentSetup({ programs, home, query: () => Promise.reject(new Error('broken')) });
  assert.equal((await setup.detect()).state, 'ready');
  await setImmediate();
  assert.equal((await setup.models())[0].id, setup.defaultModel);
  assert.deepEqual(await setup.usage?.(), { known: false, buckets: [] });
});

test('the models of Antigravity never wait for agy, and the last known list stays until a new one is there', async () => {
  const answers: ((result: RunResult) => void)[] = [];
  const result = (out: string, code = 0): RunResult => ({ code, out, err: '', missing: false });
  const programs: Programs = {
    platform: 'darwin',
    which: () => '/usr/local/bin/agy',
    run: (_cmd, [command]) =>
      command === 'models' ? new Promise((resolve) => answers.push(resolve)) : Promise.resolve(result('1.6.0')),
  };
  const home = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-models-')), 'own-home');
  const setup = antigravityAgentSetup({ programs, home });
  const known = await setup.models();
  const answer = async (next: RunResult) => {
    assert.equal((await setup.detect()).state, 'ready');
    const before = await setup.models();
    answers.pop()?.(next);
    await setImmediate();
    return { before, after: (await setup.models()).map((m) => m.id) };
  };

  const first = await answer(result('gemini-9-pro\tGemini 9 Pro\n'));
  assert.deepEqual(first.before, known, 'while agy has not answered, the known models are offered');
  assert.deepEqual(first.after, ['gemini-9-pro']);
  assert.deepEqual((await answer(result('', 1))).after, ['gemini-9-pro'], 'a failed call keeps the last list');
  assert.deepEqual((await answer(result(''))).after, ['gemini-9-pro'], 'an empty answer keeps the last list');
});

test('a program that does not start is missing, with the reason', async () => {
  for (const { found } of [await detectClaude({}), await detectAgy({})])
    assert.deepEqual(found, { state: 'missing', problem: 'no libc' });
});

test('a version nobody can read is not too old', async () => {
  const claude = await detectClaude({ version: 'nightly', status: '{"loggedIn":true}' });
  assert.deepEqual(claude.found, { state: 'ready', path: claude.file });
  assert.equal((await detectAgy({ version: 'nightly', status: 'ok' })).found.state, 'ready');
});

test(
  "every call of agy gets Ibis' own home, which only its owner can open, and keeps off the keychain",
  { timeout: 20_000 },
  async () => {
    const { setup, home, calls } = await detectAgy({ version: '1.6.0', status: 'ok' });
    while ((await setup.models())[0].id !== 'gemini-9-pro') await setTimeout(10);
    await setup.usage?.();
    const made = (await calls()).map((call) => call.split(' '));
    assert.deepEqual([...new Set(made.map(([, , command]) => command))].sort(), [
      '--version',
      'login',
      'models',
      'usage',
    ]);
    assert.deepEqual([...new Set(made.map(([own, storage]) => `${own} ${storage}`))], [`${home} true`]);
    assert.equal((await fs.stat(home)).mode & 0o777, 0o700);
  },
);

test('a login of Antigravity from an older version still counts', async () => {
  const { programs, home, file } = await computerWith('agy', { version: '1.6.0' });
  await fs.writeFile(
    file,
    `#!/bin/sh\ncase "$1" in --version) echo 1.6.0 ;; *) test -f "$HOME/${LOGIN_TOKEN}" && test -f "$HOME/${LOGIN_MARKER}" ;; esac\n`,
    { mode: 0o755 },
  );
  const setup = antigravityAgentSetup({ programs, home });
  assert.equal((await setup.detect()).state, 'loggedOut');
  await fs.mkdir(path.dirname(path.join(home, LOGIN_TOKEN)), { recursive: true });
  await fs.writeFile(path.join(home, LOGIN_TOKEN), 'made-up');
  assert.equal((await setup.detect()).state, 'ready');
});

test('without a program no home is made for it', async () => {
  for (const { home } of [await detectAgy(null), await detectCodex(null)]) await assert.rejects(fs.stat(home));
});

test('a program from Homebrew is updated by brew, any other by itself', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-brew-'));
  const real = path.join(dir, 'Caskroom/antigravity-cli/1.6.0/agy');
  await fs.mkdir(path.dirname(real), { recursive: true });
  await fs.writeFile(real, '');
  const link = path.join(dir, 'agy');
  await fs.symlink(real, link);
  const setup = antigravityAgentSetup({ home: dir });
  assert.deepEqual(setup.updateStep(link), { command: null, typed: 'brew upgrade --cask antigravity-cli' });
  assert.equal(setup.updateStep('/home/kim/.local/bin/agy').typed, 'agy update');
  const codexPath = path.join(dir, 'Caskroom/codex/0.179.0/codex');
  await fs.mkdir(path.dirname(codexPath), { recursive: true });
  await fs.writeFile(codexPath, '');
  const codex = codexAgentSetup({ home: dir });
  assert.deepEqual(codex.updateStep(codexPath), { command: null, typed: 'brew upgrade --cask codex' });
  assert.equal(codex.updateStep('/home/kim/.local/bin/codex').typed, 'codex update');
  assert.equal(claudeAgentSetup({}).updateStep('/home/kim/.local/bin/claude').typed, 'claude update');
});
