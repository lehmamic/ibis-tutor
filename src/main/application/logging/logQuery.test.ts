import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { StoredLogEntry } from '../abstractions/ILogFiles.ts';
import { compareKeys, groupOf, groupSummary, matches, readPage, toView } from './logQuery.ts';

const at = (second: number) => `2026-12-10T10:00:${String(second).padStart(2, '0')}.000Z`;
const entry = (
  second: number,
  level: StoredLogEntry['level'],
  event: string,
  fields: StoredLogEntry['fields'] = {},
  extra: Partial<StoredLogEntry> = {},
): StoredLogEntry => ({ key: `${at(second)}#0`, t: at(second), level, area: 'jobs', event, fields, ...extra });

test('the group is the correlation id, else the job id, else the session id', () => {
  assert.equal(groupOf(entry(0, 'info', 'a', { correlationId: 'c1', jobId: 'j1' })), 'c1');
  assert.equal(groupOf(entry(0, 'info', 'a', { jobId: 'j1', sessionId: 's1' })), 'j1');
  assert.equal(groupOf(entry(0, 'info', 'a', { sessionId: 's1' })), 's1');
  assert.equal(groupOf(entry(0, 'info', 'a', { correlationId: '' })), undefined);
  assert.deepEqual(toView(entry(0, 'info', 'a', { durationMs: 40, jobId: 'j1' })), {
    ...entry(0, 'info', 'a', { durationMs: 40, jobId: 'j1' }),
    durationMs: 40,
    group: 'j1',
  });
});

test('each filter alone and combined', () => {
  const warn = toView(entry(5, 'warn', 'call.slow', { model: 'Opus' }, { area: 'claude' }));
  assert.ok(matches(warn, {}));
  assert.ok(matches(warn, { levels: ['warn', 'error'] }));
  assert.ok(!matches(warn, { levels: ['error'] }));
  assert.ok(matches(warn, { areas: ['claude'] }));
  assert.ok(!matches(warn, { areas: ['jobs'] }));
  assert.ok(matches(warn, { since: at(5), until: at(5) }));
  assert.ok(!matches(warn, { since: at(6) }));
  assert.ok(!matches(warn, { until: at(4) }));
  assert.ok(matches(warn, { levels: ['warn'], areas: ['claude'], text: 'SLOW' }));
  assert.ok(!matches(warn, { levels: ['warn'], areas: ['claude'], text: 'fast' }));
});

test('the search looks into event, area, field names and values, and the error', () => {
  const failed = toView(
    entry(
      1,
      'error',
      'job.failed',
      { jobId: 'j-77', retries: 3 },
      { error: { name: 'TypeError', message: 'x is undefined', code: 'E_NOPE', stack: 'at hidden' } },
    ),
  );
  for (const text of ['job.failed', 'jobs', 'retries', 'j-77', '3', 'typeerror', 'undefined', 'e_nope'])
    assert.ok(matches(failed, { text }), text);
  assert.ok(!matches(failed, { text: 'hidden' }));
});

test('keys compare by time first, then by their number', () => {
  assert.ok(compareKeys(`${at(1)}#0`, `${at(2)}#0`) < 0);
  assert.ok(compareKeys(`${at(1)}#2`, `${at(1)}#10`) < 0);
  assert.equal(compareKeys(`${at(1)}#3`, `${at(1)}#3`), 0);
});

test('a page lists the newest first, pages back with a cursor and says when more is there', () => {
  const stored = Array.from({ length: 5 }, (_, i) => entry(i, i === 3 ? 'warn' : 'info', `e${i}`));
  const first = readPage(stored, { limit: 2 });
  assert.deepEqual(
    first.entries.map((e) => e.event),
    ['e4', 'e3'],
  );
  assert.equal(first.total, 5);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.areas, ['jobs']);
  const next = readPage(stored, { limit: 2, before: first.entries.at(-1)!.key });
  assert.deepEqual(
    next.entries.map((e) => e.event),
    ['e2', 'e1'],
  );
  const last = readPage(stored, { limit: 2, before: next.entries.at(-1)!.key });
  assert.deepEqual(
    last.entries.map((e) => e.event),
    ['e0'],
  );
  assert.equal(last.hasMore, false);
  const problems = readPage(stored, { levels: ['warn', 'error'] });
  assert.deepEqual(
    problems.entries.map((e) => e.event),
    ['e3'],
  );
  assert.equal(problems.total, 1);
});

test('live reading returns only what came after the newest entry already shown', () => {
  const stored = Array.from({ length: 4 }, (_, i) => entry(i, 'info', `e${i}`));
  const page = readPage(stored, { after: `${at(1)}#0` });
  assert.deepEqual(
    page.entries.map((e) => e.event),
    ['e3', 'e2'],
  );
  assert.equal(page.hasMore, false);
  assert.deepEqual(readPage(stored, { after: `${at(3)}#0` }).entries, []);
});

test('a group shows its entries with the number and the total time', () => {
  const stored = [
    entry(0, 'info', 'call.start', { correlationId: 'c1' }),
    entry(1, 'info', 'other'),
    entry(3, 'info', 'call.done', { correlationId: 'c1', durationMs: 2500 }),
  ];
  const page = readPage(stored, { group: 'c1' });
  assert.deepEqual(
    page.entries.map((e) => e.event),
    ['call.done', 'call.start'],
  );
  assert.deepEqual(page.group, { id: 'c1', count: 2, firstT: at(0), lastT: at(3), durationMs: 3000 });
  const long = groupSummary('c1', [toView(entry(0, 'info', 'x', { correlationId: 'c1', durationMs: 9000 }))]);
  assert.equal(long?.durationMs, 9000);
  assert.equal(groupSummary('none', stored.map(toView)), undefined);
});
