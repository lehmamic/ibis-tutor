import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { sandboxed, type SandboxFolders, sandboxFor } from './agySandbox.ts';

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
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-sandbox-')));
  const at = (...names: string[]) => path.join(root, ...names);
  for (const dir of ['program', 'episode', 'store', 'kids/kim', 'kids/other', 'login'])
    fs.mkdirSync(at(dir), { recursive: true });
  fs.writeFileSync(at('program', 'agy'), SCRIPT, { mode: 0o755 });
  fs.writeFileSync(at('kids/kim', 'a.txt'), 'inside');
  fs.writeFileSync(at('kids/other', 'a.txt'), SECRET);
  fs.writeFileSync(at('login', 'token'), 'made-up');
  fs.writeFileSync(at('login', 'other'), SECRET);
  fs.symlinkSync(at('kids/other', 'a.txt'), at('kids/kim', 'link.txt'));
  const folders: SandboxFolders = {
    episode: at('episode'),
    login: at('login', 'token'),
    store: at('store'),
    kid: at('kids/kim'),
  };
  const run = (args: string[], released = folders) => {
    const { command, args: all } = sandboxed({ command: at('program', 'agy'), folder: at('program') }, released, args);
    return spawnSync(command, all, { encoding: 'utf8', cwd: released.kid ?? released.episode });
  };
  return { at, folders, run };
}

test("the child's folder and the login are readable", macOnly, () => {
  const { at, run } = world();
  assert.equal(run(['read', at('kids/kim', 'a.txt')]).stdout, 'inside\n');
  assert.equal(run(['read', at('login', 'token')]).stdout, 'made-up\n');
});

test('another folder is closed in every spelling, through a link and when it is made later', macOnly, () => {
  const { at, run } = world();
  fs.mkdirSync(at('kids/later'));
  fs.writeFileSync(at('kids/later', 'a.txt'), SECRET);
  const other = at('kids/other', 'a.txt');
  for (const file of [
    other,
    other.toUpperCase(),
    at('kids/kim', 'link.txt'),
    `${at('kids/kim')}/../other/a.txt`,
    `/System/Volumes/Data${other}`,
    at('kids/later', 'a.txt'),
    at('login', 'other'),
  ]) {
    const { stdout, stderr } = run(['read', file]);
    assert.ok(!stdout.includes(SECRET), file);
    assert.match(stderr, /Operation not permitted/, file);
  }
});

test("without file access the child's folder is closed too", macOnly, () => {
  const { at, folders, run } = world();
  const { stderr } = run(['read', at('kids/kim', 'a.txt')], { ...folders, kid: undefined });
  assert.match(stderr, /Operation not permitted/);
});

test('only the episode can be written', macOnly, () => {
  const { at, run } = world();
  run(['write', at('episode', 'new.txt')]);
  run(['write', at('kids/kim', 'new.txt')]);
  run(['write', at('login', 'token')]);
  assert.ok(fs.existsSync(at('episode', 'new.txt')));
  assert.ok(!fs.existsSync(at('kids/kim', 'new.txt')));
  assert.equal(fs.readFileSync(at('login', 'token'), 'utf8'), 'made-up');
});

test('no other program starts', macOnly, () => {
  assert.match(world().run(['start', '/bin/ls']).stderr, /Operation not permitted/);
});

test('a folder name cannot change the rules', () => {
  const folder = '/x")(allow file-read*)';
  const { args } = sandboxed({ command: '/p/agy', folder: '/p' }, { episode: folder, login: '/l' }, ['-p=hi']);
  assert.ok(!args[1].includes('/x'));
  assert.ok(args.includes(`EPISODE=${folder}`));
  assert.deepEqual(args.slice(-2), ['/p/agy', '-p=hi']);
});

test('there is a sandbox only on macOS', () => {
  assert.equal(sandboxFor('darwin'), sandboxed);
  assert.equal(sandboxFor('linux'), null);
  assert.equal(sandboxFor('win32'), null);
});
