import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

const home = await useTempIbisHome('ibis-storage-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const storage = await import('./storage.ts');

test('writeJson writes the whole file and leaves no temporary file', async () => {
  const folder = path.join(home, 'atomic', 'new-folder');
  const file = path.join(folder, 'data.json');
  await storage.writeJson(file, { a: 1, list: [1, 2, 3] });
  await storage.writeJson(file, { a: 2 });
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), { a: 2 });
  assert.deepEqual(await fs.readdir(folder), ['data.json']);
});

test('a failed atomic write leaves no temporary file', async () => {
  const folder = path.join(home, 'atomic-fail');
  await fs.mkdir(path.join(folder, 'target'), { recursive: true });
  await assert.rejects(storage.writeFileAtomic(path.join(folder, 'target'), 'text'));
  assert.deepEqual(await fs.readdir(folder), ['target']);
});

test('appendDurable adds lines in order', async () => {
  const file = path.join(home, 'append', 'lines.jsonl');
  for (const n of ['one\n', 'two\n', 'three\n']) await storage.appendDurable(file, n);
  assert.equal(await fs.readFile(file, 'utf8'), 'one\ntwo\nthree\n');
});
