import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { findCodex, nativeCodex } from './codexProgram.ts';

const unixOnly = { skip: process.platform === 'win32' };
const tempFolder = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-program-')));
const program = (file: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '#!/bin/bash\n', { mode: 0o755 });
  return file;
};
const NATIVE = 'codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';

test('a program in a folder of the user releases only itself', unixOnly, () => {
  const home = tempFolder();
  const command = program(path.join(home, '.codex', 'releases', 'bin', 'codex'));
  fs.mkdirSync(path.join(home, 'bin'));
  fs.symlinkSync(command, path.join(home, 'bin', 'codex'));
  assert.deepEqual(findCodex(path.join(home, 'bin'), home), { command, folder: command });
});

test('the codex of npm leads to the real program, nested in its package or next to it', unixOnly, () => {
  for (const place of ['@openai/codex/node_modules/@openai', '@openai']) {
    const modules = tempFolder();
    const script = program(path.join(modules, '@openai/codex/bin/codex.js'));
    assert.equal(nativeCodex(script, 'arm64'), null);
    const real = program(path.join(modules, place, NATIVE));
    assert.equal(nativeCodex(script, 'arm64'), real);
    assert.equal(nativeCodex(script, 'ia32'), null);
  }
});
