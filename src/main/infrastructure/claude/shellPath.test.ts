import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { fixPath, mergePath, readLoginShell } from './shellPath.ts';

const unix = { skip: process.platform === 'win32' };

test('mergePath keeps the old folders, adds the shell folders and the usual install folders, none twice', () => {
  const merged = mergePath('/usr/bin:/bin', 'noise__PATH__/opt/x/bin:/usr/bin__PATH__', '/Users/kim').split(':');
  assert.deepEqual(merged.slice(0, 3), ['/usr/bin', '/bin', '/opt/x/bin']);
  assert.ok(merged.includes('/Users/kim/.local/bin'));
  assert.equal(new Set(merged).size, merged.length);
});

test('fixPath keeps the old folders and adds the usual install folders', unix, async () => {
  const env: NodeJS.ProcessEnv = { PATH: '/usr/bin:/bin', SHELL: '/bin/sh' };
  await fixPath(env);
  const parts = env.PATH!.split(':');
  assert.deepEqual(parts.slice(0, 2), ['/usr/bin', '/bin']);
  assert.ok(parts.includes(path.join(os.homedir(), '.local/bin')));
  assert.equal(new Set(parts).size, parts.length, 'no folder twice');
});

test('fixPath survives a shell that does not exist and says the shell did not answer', unix, async () => {
  const env: NodeJS.ProcessEnv = { PATH: '/usr/bin', SHELL: '/does/not/exist' };
  assert.deepEqual(await fixPath(env), { fromShell: false });
  assert.ok(env.PATH!.startsWith('/usr/bin:'));
});

test('fixPath takes the folders of the login shell and does not wait for it on the main thread', unix, async () => {
  const env: NodeJS.ProcessEnv = { PATH: '/usr/bin', SHELL: '/bin/zsh' };
  let answer: (out: string) => void = () => {};
  const pending = fixPath(env, () => new Promise((resolve) => (answer = resolve)));
  assert.equal(env.PATH, '/usr/bin');
  answer('__PATH__/Users/kim/.nvm/bin__PATH__');
  assert.deepEqual(await pending, { fromShell: true });
  assert.ok(env.PATH!.split(':').includes('/Users/kim/.nvm/bin'));
});

function stubbornShell(body: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-shell-'));
  const file = path.join(dir, 'shell');
  fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return file;
}

test(
  'readLoginShell gives up after its timeout even when the shell ignores TERM and a helper keeps stdout open',
  unix,
  async () => {
    const shell = stubbornShell("trap '' TERM\nsleep 3 &\nwhile :; do sleep 1; done");
    const started = Date.now();
    await assert.rejects(readLoginShell(shell, 300), /timeout/);
    assert.ok(Date.now() - started < 2000);
  },
);

test('readLoginShell answers as soon as the path is printed, even when a helper keeps stdout open', unix, async () => {
  const shell = stubbornShell('sleep 3 &\nprintf "__PATH__/opt/x/bin__PATH__"');
  const started = Date.now();
  assert.match(await readLoginShell(shell, 2000), /__PATH__\/opt\/x\/bin__PATH__/);
  assert.ok(Date.now() - started < 1500);
});
