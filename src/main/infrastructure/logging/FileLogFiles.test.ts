import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { FileLogFiles } from './FileLogFiles.ts';

test('saving the log writes all files into one, oldest first', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-export-'));
  fs.writeFileSync(path.join(dir, 'main.2.log'), '{"n":1}\n');
  fs.writeFileSync(path.join(dir, 'main.1.log'), '{"n":2}');
  fs.writeFileSync(path.join(dir, 'main.log'), '{"n":3}\n');
  const target = path.join(dir, 'saved.jsonl');
  const files = new FileLogFiles(dir);
  assert.equal(files.folder(), dir);
  await files.exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '{"n":1}\n{"n":2}\n{"n":3}\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('saving works with only the current file and with no file at all', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-export-'));
  const target = path.join(dir, 'saved.jsonl');
  await new FileLogFiles(dir).exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '');
  fs.writeFileSync(path.join(dir, 'main.log'), '{"n":1}\n');
  await new FileLogFiles(dir).exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '{"n":1}\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the excerpt reads all log files, also an archived one, and has no log file to read when none exists', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-excerpt-'));
  const now = new Date('2026-12-10T10:00:00.000Z');
  assert.equal(await new FileLogFiles(dir).excerpt(now), '');
  const record = (t: string, event: string) => JSON.stringify({ t, level: 'warn', area: 'startup', event, fields: {} });
  fs.writeFileSync(path.join(dir, 'main.1.log'), record('2026-12-09T10:00:00.000Z', 'old.warn'));
  fs.writeFileSync(path.join(dir, 'main.log'), record('2026-12-10T09:59:00.000Z', 'new.warn') + '\n');
  assert.equal(
    await new FileLogFiles(dir).excerpt(now),
    '2026-12-09T10:00:00.000Z WARN [startup] old.warn\n2026-12-10T09:59:00.000Z WARN [startup] new.warn',
  );
  fs.rmSync(dir, { recursive: true, force: true });
});
