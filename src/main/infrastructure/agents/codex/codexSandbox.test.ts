import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { codexSandboxFor, sandboxedCodex } from './codexSandbox.ts';

const macOnly = { skip: process.platform !== 'darwin' };
const SECRET = 'violet-otter';

const SCRIPT = `#!/bin/bash
case "$1" in
  read) echo "$(<"$2")" ;;
  write) echo hi > "$2" ;;
  start) "$2" ;;
esac
`;

function world() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-sandbox-')));
  const at = (...names: string[]) => path.join(root, ...names);
  for (const dir of ['program', 'episode', 'store', 'kids/kim', 'login']) fs.mkdirSync(at(dir), { recursive: true });
  fs.writeFileSync(at('program', 'codex'), SCRIPT, { mode: 0o755 });
  for (const name of ['codex-code-mode-host', 'neighbour'])
    fs.writeFileSync(at('program', name), `#!/bin/bash\necho ${name}\n`, { mode: 0o755 });
  fs.writeFileSync(at('login', 'auth.json'), 'made-up');
  for (const file of ['store/SKILL.md', 'kids/kim/a.txt', 'other.txt']) fs.writeFileSync(at(file), SECRET);
  const command = at('program', 'codex');
  const runIn = (folder: string, args: string[]) => {
    const program = { command, folder };
    const confined = sandboxedCodex(program, { episode: at('episode'), login: at('login') }, args);
    return spawnSync(confined.command, confined.args, { encoding: 'utf8', cwd: at('episode') });
  };
  const run = (...args: string[]) => runIn(at('program'), args);
  const runAlone = (...args: string[]) => runIn(command, args);
  return { at, run, runAlone };
}

test("Codex reads its login, but neither the child's folder nor the skills nor anything else", macOnly, () => {
  const { at, run } = world();
  assert.equal(run('read', at('login/auth.json')).stdout, 'made-up\n');
  for (const file of ['kids/kim/a.txt', 'store/SKILL.md', 'other.txt']) {
    const { stdout, stderr } = run('read', at(file));
    assert.ok(!stdout.includes(SECRET), file);
    assert.match(stderr, /Operation not permitted/, file);
  }
});

test('Codex writes only in the episode and the login folder', macOnly, () => {
  const { at, run } = world();
  for (const folder of ['episode', 'login', 'kids/kim', 'store', 'program']) run('write', at(folder, 'new.txt'));
  const written = ['episode', 'login', 'kids/kim', 'store', 'program'].filter((f) => fs.existsSync(at(f, 'new.txt')));
  assert.deepEqual(written, ['episode', 'login']);
});

test('no other program starts', macOnly, () => {
  assert.match(world().run('start', '/bin/ls').stderr, /Operation not permitted/);
});

test('a Codex that releases only itself still starts its own tool host, and nothing else next to it', macOnly, () => {
  const { at, runAlone } = world();
  assert.equal(runAlone('start', at('program', 'codex-code-mode-host')).stdout, 'codex-code-mode-host\n');
  assert.match(runAlone('start', at('program', 'neighbour')).stderr, /Operation not permitted/);
});

test('there is a sandbox only on macOS', () => {
  assert.equal(codexSandboxFor('darwin'), sandboxedCodex);
  assert.equal(codexSandboxFor('linux'), null);
  assert.equal(codexSandboxFor('win32'), null);
});
