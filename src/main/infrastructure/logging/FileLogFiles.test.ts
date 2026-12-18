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

const entry = (t: string, level: string, event: string, fields: Record<string, unknown> = {}) =>
  JSON.stringify({ t, level, area: 'jobs', event, fields });

test('the records come from all rotated files, oldest first, without broken lines', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-records-'));
  fs.writeFileSync(path.join(dir, 'main.2.log'), entry('2026-12-08T10:00:00.000Z', 'info', 'oldest') + '\n');
  fs.writeFileSync(path.join(dir, 'main.1.log'), entry('2026-12-09T10:00:00.000Z', 'warn', 'older') + '\n{"cut');
  fs.writeFileSync(path.join(dir, 'main.log'), entry('2026-12-10T10:00:00.000Z', 'error', 'newest') + '\n');
  const records = await new FileLogFiles(dir).records();
  assert.deepEqual(
    records.map((r) => [r.key, r.event]),
    [
      ['2026-12-08T10:00:00.000Z#0', 'oldest'],
      ['2026-12-09T10:00:00.000Z#0', 'older'],
      ['2026-12-10T10:00:00.000Z#0', 'newest'],
    ],
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

test('an unchanged file is not parsed again, a grown one is', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-cache-'));
  const file = path.join(dir, 'main.log');
  const changed = new Date('2026-12-10T10:00:00.000Z');
  fs.writeFileSync(file, entry('2026-12-10T10:00:00.000Z', 'info', 'first') + '\n');
  fs.utimesSync(file, changed, changed);
  const files = new FileLogFiles(dir);
  assert.deepEqual(
    (await files.records()).map((r) => r.event),
    ['first'],
  );
  fs.writeFileSync(file, entry('2026-12-10T10:00:00.000Z', 'info', 'other') + '\n');
  fs.utimesSync(file, changed, changed);
  assert.deepEqual(
    (await files.records()).map((r) => r.event),
    ['first'],
  );
  fs.appendFileSync(file, entry('2026-12-10T10:00:01.000Z', 'info', 'second') + '\n');
  assert.deepEqual(
    (await files.records()).map((r) => r.event),
    ['other', 'second'],
  );
  fs.rmSync(dir, { recursive: true, force: true });
});

const LATER = new Date('2026-12-10T11:00:00.000Z');

test('the excerpt of chosen entries holds them and the usual excerpt, and without a choice only the usual one', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-chosen-'));
  fs.writeFileSync(
    path.join(dir, 'main.log'),
    [
      entry('2026-12-10T10:00:00.000Z', 'info', 'a', { jobId: 'j1' }),
      entry('2026-12-10T10:00:01.000Z', 'warn', 'b'),
      entry('2026-12-10T10:00:02.000Z', 'info', 'c'),
      '',
    ].join('\n'),
  );
  const files = new FileLogFiles(dir);
  assert.equal(
    await files.excerptOf(['2026-12-10T10:00:02.000Z#0', '2026-12-10T10:00:00.000Z#0', 'unknown#0'], LATER),
    [
      '2026-12-10T10:00:00.000Z INFO [jobs] a jobId=j1',
      '2026-12-10T10:00:01.000Z WARN [jobs] b',
      '2026-12-10T10:00:02.000Z INFO [jobs] c',
    ].join('\n'),
  );
  assert.equal(await files.excerptOf([], LATER), '2026-12-10T10:00:01.000Z WARN [jobs] b');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('saving leaves out the text of a conversation, also a cut entry, and keeps every other line as it is', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-content-'));
  const kept = [entry('2026-12-10T10:00:00.000Z', 'info', 'call.started'), '{"cut', 'plain'];
  const text = entry('2026-12-10T10:00:01.000Z', 'debug', 'call.sent', { content: 'MARKER' });
  fs.writeFileSync(
    path.join(dir, 'main.log'),
    [kept[0], text, kept[1], text.slice(0, text.indexOf('MARKER') + 3), kept[2], ''].join('\n'),
  );
  const target = path.join(dir, 'saved.jsonl');
  await new FileLogFiles(dir).exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), [...kept, ''].join('\n'));
  fs.rmSync(dir, { recursive: true, force: true });
});
