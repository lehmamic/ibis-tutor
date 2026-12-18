import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import { findOnPath } from '../setup/findOnPath.ts';
import { antigravityAgentSetup } from './antigravity/AntigravityAgentSetup.ts';
import { claudeAgentSetup } from './claude/ClaudeAgentSetup.ts';
import { type Programs, programs as computer, type RunResult } from './programs.ts';

type Fake = { version?: string; status?: string; exit?: number };

const script = ({ version = '', status = '', exit = 0 }: Fake) => `#!/bin/sh
echo "$HOME $*" >> "$(dirname "$0")/calls.txt"
case "$1" in
  --version) ${version ? `echo '${version}'` : 'echo "no libc" >&2; exit 127'} ;;
  models) printf 'gemini-9-pro\\tGemini 9 Pro\\n' ;;
  *) printf '%s\\n' '${status}'; exit ${exit} ;;
esac
`;

async function computerWith(name: 'claude' | 'agy', fake: Fake | null) {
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

test("every call of agy gets Ibis' own home, which only its owner can open", async () => {
  const { setup, home, calls } = await detectAgy({ version: '1.6.0', status: 'ok' });
  await setup.models();
  await setup.usage?.();
  const homes = (await calls()).map((call) => call.split(' ')[0]);
  assert.deepEqual([...new Set(homes)], [home]);
  assert.equal((await fs.stat(home)).mode & 0o777, 0o700);
});

test('without agy no home is made for it', async () => {
  const { home } = await detectAgy(null);
  await assert.rejects(fs.stat(home));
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
  assert.equal(claudeAgentSetup({}).updateStep('/home/kim/.local/bin/claude').typed, 'claude update');
});
