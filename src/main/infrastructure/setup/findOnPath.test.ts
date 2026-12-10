import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { findOnPath } from './findOnPath.ts';

const folder = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), name));

test('finds the first executable claude on the path', { skip: process.platform === 'win32' }, () => {
  const plain = folder('plain-');
  const bin = folder('bin-');
  fs.writeFileSync(path.join(plain, 'claude'), 'not a program', { mode: 0o644 });
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\n', { mode: 0o755 });
  assert.equal(findOnPath('claude', [plain, bin].join(path.delimiter), 'darwin'), path.join(bin, 'claude'));
});

test('returns nothing when claude is not on the path', () => {
  assert.equal(findOnPath('claude', folder('empty-'), process.platform), undefined);
  assert.equal(findOnPath('claude', '', process.platform), undefined);
});

test('on Windows the .exe and .cmd files count', () => {
  const bin = folder('win-');
  fs.writeFileSync(path.join(bin, 'claude.cmd'), '@echo off\n');
  assert.equal(findOnPath('claude', bin, 'win32'), path.join(bin, 'claude.cmd'));
});
