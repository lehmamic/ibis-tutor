import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { loadLogKey, LOG_KEY_FILE } from './logKey.ts';

const tempFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-key-'));

test('the first start creates a private key in the config folder and later starts reuse it', () => {
  const folder = path.join(tempFolder(), 'config');
  const key = loadLogKey(folder);
  assert.match(key, /^[0-9a-f]{64}$/);
  const file = path.join(folder, LOG_KEY_FILE);
  assert.equal(fs.readFileSync(file, 'utf8'), key);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(loadLogKey(folder), key);
});

test('a broken key file is replaced by a new key', () => {
  const folder = tempFolder();
  fs.writeFileSync(path.join(folder, LOG_KEY_FILE), 'not a key');
  const key = loadLogKey(folder);
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.equal(fs.readFileSync(path.join(folder, LOG_KEY_FILE), 'utf8'), key);
});

test('a folder that cannot be written still gives a key', () => {
  const blocker = path.join(tempFolder(), 'file');
  fs.writeFileSync(blocker, '');
  assert.match(loadLogKey(path.join(blocker, 'config')), /^[0-9a-f]{64}$/);
});
