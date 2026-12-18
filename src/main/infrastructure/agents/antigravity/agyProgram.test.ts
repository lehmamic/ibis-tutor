import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { findAgy } from './agyProgram.ts';

const unixOnly = { skip: process.platform === 'win32' };
const tempFolder = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-program-')));
const program = (file: string, mode = 0o755) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '#!/bin/bash\n', { mode });
  return file;
};

test('agy is found on the PATH with its folder', unixOnly, () => {
  const dir = tempFolder();
  const command = program(path.join(dir, 'bin', 'agy'));
  const found = findAgy(['relative', path.join(dir, 'none'), path.join(dir, 'bin')].join(':'), '/home/kim');
  assert.deepEqual(found, { command, folder: path.join(dir, 'bin') });
});

test("for Homebrew's wrapper the folder is the one with the real program", unixOnly, () => {
  const dir = tempFolder();
  const command = program(path.join(dir, 'cask', '.homebrew-command-wrappers', 'agy'));
  fs.mkdirSync(path.join(dir, 'bin'));
  fs.symlinkSync(command, path.join(dir, 'bin', 'agy'));
  assert.deepEqual(findAgy(path.join(dir, 'bin'), '/home/kim'), { command, folder: path.join(dir, 'cask') });
});

test('a program right in the home folder never releases the home folder', unixOnly, () => {
  const home = tempFolder();
  const command = program(path.join(home, 'agy'));
  assert.deepEqual(findAgy(home, home), { command, folder: command });
});

test('a program in a folder of the user releases only itself', unixOnly, () => {
  const home = tempFolder();
  const command = program(path.join(home, 'Downloads', 'agy'));
  assert.deepEqual(findAgy(path.dirname(command), home), { command, folder: command });
});

test('a Homebrew below the home folder keeps the folder with the real program', unixOnly, () => {
  const home = tempFolder();
  const command = program(path.join(home, 'homebrew', 'cask', '.homebrew-command-wrappers', 'agy'));
  assert.deepEqual(findAgy(path.dirname(command), home), { command, folder: path.join(home, 'homebrew', 'cask') });
});

test('without a program that can run there is none', unixOnly, () => {
  const dir = tempFolder();
  program(path.join(dir, 'agy'), 0o644);
  assert.equal(findAgy(dir, '/home/kim'), null);
});
