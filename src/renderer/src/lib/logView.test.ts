import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { LogEntryView } from '../../../shared/views/log.ts';
import { asJsonLines, durationText, NO_SELECTION, onlyProblems, reportTitle, select, sinceOf } from './logView.ts';

const entry = (key: string, level: LogEntryView['level'], event: string): LogEntryView => ({
  key,
  t: '2026-12-10T10:00:00.000Z',
  level,
  area: 'jobs',
  event,
  fields: { jobId: 'j1' },
  group: 'j1',
});

test('durations read in ms, seconds or minutes', () => {
  assert.equal(durationText(42), '42 ms');
  assert.equal(durationText(2500), '2.5 s');
  assert.equal(durationText(125_000), '2 min 5 s');
});

test('time ranges start that long ago, and «all» has no start', () => {
  const now = Date.parse('2026-12-10T10:00:00.000Z');
  assert.equal(sinceOf('1h', now), '2026-12-10T09:00:00.000Z');
  assert.equal(sinceOf('all', now), undefined);
});

test('«only problems» means exactly warnings and errors', () => {
  assert.ok(onlyProblems(['error', 'warn']));
  assert.ok(!onlyProblems(['warn']));
  assert.ok(!onlyProblems(['info', 'warn', 'error']));
});

test('the report title names the worst entry', () => {
  assert.equal(
    reportTitle([entry('a', 'info', 'job.start'), entry('b', 'error', 'job.failed'), entry('c', 'warn', 'slow')]),
    'job.failed (jobs)',
  );
  assert.equal(reportTitle([]), '');
});

test('copied entries are JSON lines, oldest first, as they are in the log', () => {
  const text = asJsonLines([entry('b', 'warn', 'second'), entry('a', 'info', 'first')]);
  assert.deepEqual(
    text.split('\n').map((line) => JSON.parse(line).event),
    ['first', 'second'],
  );
  assert.ok(!text.includes('"key"'));
  assert.ok(!text.includes('"group"'));
});

test('click picks one, ⌘-click adds or removes, ⇧-click picks a range', () => {
  const order = ['a', 'b', 'c', 'd'];
  const one = select(NO_SELECTION, order, 'b', { toggle: false, range: false });
  assert.deepEqual(one.keys, ['b']);
  const two = select(one, order, 'd', { toggle: true, range: false });
  assert.deepEqual(two.keys, ['b', 'd']);
  assert.deepEqual(select(two, order, 'b', { toggle: true, range: false }).keys, ['d']);
  assert.deepEqual(select(one, order, 'd', { toggle: false, range: true }).keys, ['b', 'c', 'd']);
  assert.deepEqual(select(one, order, 'a', { toggle: false, range: true }).keys, ['a', 'b']);
});
