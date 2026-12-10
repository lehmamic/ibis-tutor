import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lineOf, parsedRecord, parsedRecords, withKeys } from './logRecords.ts';

const T = '2026-12-10T10:00:00.000Z';

test('a valid line becomes a record, and only plain field values are kept', () => {
  const record = parsedRecord(
    JSON.stringify({
      t: T,
      level: 'warn',
      area: 'claude',
      event: 'call.slow',
      fields: { durationMs: 12, ok: false, note: null, nested: { a: 1 } },
      error: { name: 'Error', message: 'boom', code: 'E1', stack: 'at x' },
    }),
  );
  assert.deepEqual(record, {
    t: T,
    level: 'warn',
    area: 'claude',
    event: 'call.slow',
    fields: { durationMs: 12, ok: false, note: null },
    error: { name: 'Error', message: 'boom', code: 'E1', stack: 'at x' },
  });
});

test('broken lines, unknown levels and missing times are skipped', () => {
  assert.equal(parsedRecord('not json'), null);
  assert.equal(parsedRecord('{"broken":'), null);
  assert.equal(parsedRecord('[1,2]'), null);
  assert.equal(parsedRecord(JSON.stringify({ t: T, level: 'loud', area: 'x', event: 'e', fields: {} })), null);
  assert.equal(parsedRecord(JSON.stringify({ t: 'yesterday', level: 'info', area: 'x', event: 'e' })), null);
  assert.equal(parsedRecord(JSON.stringify({ level: 'info', area: 'x', event: 'e' })), null);
  const text = ['{"cut', JSON.stringify({ t: T, level: 'info', area: 'log', event: 'ok' }), ''].join('\n');
  assert.deepEqual(
    parsedRecords(text).map((r) => [r.event, r.fields]),
    [['ok', {}]],
  );
});

test('entries with the same time are numbered oldest first, so each key is unique and stable', () => {
  const record = (t: string, event: string) => ({ t, level: 'info' as const, area: 'log' as const, event, fields: {} });
  const keys = withKeys([record(T, 'a'), record(T, 'b'), record('2026-12-10T10:00:01.000Z', 'c'), record(T, 'd')]).map(
    (r) => r.key,
  );
  assert.deepEqual(keys, [`${T}#0`, `${T}#1`, '2026-12-10T10:00:01.000Z#0', `${T}#2`]);
});

test('a line of the excerpt shows time, level, area, event and fields', () => {
  assert.equal(
    lineOf({ t: T, level: 'error', area: 'jobs', event: 'job.failed', fields: { jobId: 'j1' } }),
    `${T} ERROR [jobs] job.failed jobId=j1`,
  );
});
