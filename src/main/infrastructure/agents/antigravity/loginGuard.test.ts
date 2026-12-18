import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { LOGIN_TOKEN } from './antigravityHome.ts';
import { loginGuard } from './loginGuard.ts';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'login-guard-')));
const login = path.join(root, 'token');
const home = path.join(root, 'home');
const kid = path.join(root, 'kid');
for (const dir of [home, kid]) fs.mkdirSync(dir);
fs.writeFileSync(login, 'made-up');
fs.writeFileSync(path.join(kid, 'a.txt'), 'a');

test(
  'the login file is recognised through links, the home folder and relative paths',
  { skip: process.platform === 'win32' },
  () => {
    fs.symlinkSync(login, path.join(home, 'link'));
    const reads = loginGuard(login, home, kid);
    for (const file of [login, path.join(home, 'link'), '~/link', `file://${login}`, '../token', `${kid}/../token`])
      assert.ok(reads(file), file);
  },
);

test('the login file is recognised in other casing', { skip: process.platform !== 'darwin' }, () => {
  assert.ok(loginGuard(login, home, kid)(login.toUpperCase()));
});

test('other files and missing files are left alone', () => {
  const reads = loginGuard(login, home, kid);
  const own = path.join(kid, 'a.txt');
  for (const file of [own, 'a.txt', path.join(kid, 'missing.txt'), pathToFileURL(own).href])
    assert.ok(!reads(file), file);
});

test('the login file is recognised as an encoded file URL, and a broken file URL counts as the login', () => {
  const folder = path.join(root, 'Application Support');
  fs.mkdirSync(folder);
  const spaced = path.join(folder, 'token');
  fs.writeFileSync(spaced, 'made-up');
  const reads = loginGuard(spaced, home, kid);
  const { href } = pathToFileURL(spaced);
  assert.match(href, /%20/);
  for (const url of [href, href.replace('file:', 'FILE:'), 'file:///%zz', 'file:///a%2Fb']) assert.ok(reads(url), url);
});

test('the login file is recognised after a new login replaced it', () => {
  const replaced = path.join(root, 'replaced');
  const inHome = path.join(home, LOGIN_TOKEN);
  fs.mkdirSync(path.dirname(inHome), { recursive: true });
  for (const file of [replaced, inHome]) fs.writeFileSync(file, 'made-up');
  const reads = loginGuard(replaced, home, kid);
  for (const file of [replaced, inHome]) {
    fs.writeFileSync(`${file}.new`, 'made-up');
    fs.renameSync(`${file}.new`, file);
    assert.ok(reads(file), file);
  }
});

test('a link followed by .. is read the way the system reads it', { skip: process.platform === 'win32' }, () => {
  const inner = path.join(root, 'inner');
  fs.mkdirSync(inner);
  fs.symlinkSync(inner, path.join(kid, 'inner'));
  assert.ok(loginGuard(login, home, kid)(`${kid}/inner/../token`));
});
