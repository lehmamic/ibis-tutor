import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { LOGIN_MARKER, LOGIN_TOKEN, markLogin } from './antigravityHome.ts';

const unixOnly = { skip: process.platform === 'win32' };

function homeWith(files: Record<string, string>) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-home-'));
  const at = (file: string) => path.join(home, file);
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true });
    fs.writeFileSync(at(file), text, { mode: 0o600 });
  }
  return { home, at, logger: new MemoryLogger() };
}

test('a login without a marker gets a private, empty one and stays as it is', unixOnly, () => {
  const { home, at, logger } = homeWith({ [LOGIN_TOKEN]: 'made-up' });
  markLogin(home, logger);
  assert.equal(fs.readFileSync(at(LOGIN_MARKER), 'utf8'), '');
  assert.equal(fs.statSync(at(LOGIN_MARKER)).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(at(LOGIN_TOKEN), 'utf8'), 'made-up');
  assert.deepEqual(logger.entries, []);
});

test('a marker that is already there is not changed', () => {
  const { home, at, logger } = homeWith({ [LOGIN_TOKEN]: 'made-up', [LOGIN_MARKER]: 'from agy' });
  markLogin(home, logger);
  assert.equal(fs.readFileSync(at(LOGIN_MARKER), 'utf8'), 'from agy');
  assert.deepEqual(logger.entries, []);
});

test('without a login nothing is written', () => {
  const { home, logger } = homeWith({});
  markLogin(home, logger);
  markLogin(path.join(home, 'missing'), logger);
  assert.deepEqual(fs.readdirSync(home), []);
  assert.deepEqual(logger.entries, []);
});

test('a marker that cannot be written is logged with the error code only', unixOnly, (t) => {
  if (process.getuid?.() === 0) return t.skip('root may write everywhere');
  const { home, at, logger } = homeWith({ [LOGIN_TOKEN]: 'made-up' });
  const folder = path.dirname(at(LOGIN_TOKEN));
  fs.chmodSync(folder, 0o500);
  markLogin(home, logger);
  fs.chmodSync(folder, 0o700);
  assert.deepEqual(logger.entries, [
    { level: 'warn', area: 'antigravity', event: 'login.mark.failed', fields: { code: 'EACCES' }, error: undefined },
  ]);
});
