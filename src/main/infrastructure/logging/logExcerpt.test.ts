import assert from 'node:assert/strict';
import { test } from 'node:test';

import { excerptOfKeys, logExcerpt, MAX_EXCERPT_LINES, PROBLEMS_KEPT } from './logExcerpt.ts';
import { parsedRecord, withKeys } from './logRecords.ts';

const NOW = new Date('2026-12-10T10:00:00.000Z');
const line = (minutesAgo: number, level: string, event: string, fields: Record<string, unknown> = {}) =>
  JSON.stringify({
    t: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    level,
    area: 'startup',
    event,
    fields,
  });

test('the excerpt keeps everything of the last ten minutes and older warnings and errors, in order', () => {
  const excerpt = logExcerpt(
    [
      line(60, 'info', 'old.info'),
      line(50, 'warn', 'old.warn', { step: 'x' }),
      'not json',
      '{"broken":',
      line(5, 'info', 'recent.info', { durationMs: 12 }),
      line(1, 'error', 'recent.error'),
    ],
    NOW,
  );
  assert.equal(
    excerpt,
    [
      '2026-12-10T09:10:00.000Z WARN [startup] old.warn step=x',
      '2026-12-10T09:55:00.000Z INFO [startup] recent.info durationMs=12',
      '2026-12-10T09:59:00.000Z ERROR [startup] recent.error',
    ].join('\n'),
  );
});

test('only the newest old problems are kept, and the excerpt has a line limit', () => {
  const old = Array.from({ length: PROBLEMS_KEPT + 5 }, (_, i) => line(100 - i, 'warn', `w${i}`));
  const excerpt = logExcerpt(old, NOW).split('\n');
  assert.equal(excerpt.length, PROBLEMS_KEPT);
  assert.match(excerpt[0], /w5$/);
  const many = Array.from({ length: MAX_EXCERPT_LINES + 50 }, (_, i) => line(5, 'info', `i${i}`));
  const cut = logExcerpt(many, NOW).split('\n');
  assert.equal(cut.length, MAX_EXCERPT_LINES);
  assert.match(cut.at(-1)!, /i249$/);
});

test('a busy log never pushes the older problems out, and debug lines stay out', () => {
  const busy = Array.from({ length: MAX_EXCERPT_LINES + 50 }, (_, i) => line(5, 'info', `i${i}`));
  const excerpt = logExcerpt([line(30, 'error', 'old.error'), line(4, 'debug', 'noise'), ...busy], NOW).split('\n');
  assert.equal(excerpt.length, MAX_EXCERPT_LINES);
  assert.match(excerpt[0], /old\.error$/);
  assert.match(excerpt.at(-1)!, /i249$/);
  assert.ok(!excerpt.some((l) => l.includes('noise')));
});

test('an empty log gives an empty excerpt', () => {
  assert.equal(logExcerpt([], NOW), '');
});

test('every chosen entry goes into the excerpt, oldest first, even beyond the line limit', () => {
  const lines = Array.from({ length: MAX_EXCERPT_LINES + 50 }, (_, i) => line(300 - i, 'info', `c${i}`));
  const records = withKeys(lines.map(parsedRecord).filter((r) => r !== null));
  const keys = records.map((r) => r.key).reverse();
  const excerpt = excerptOfKeys(records, keys, NOW).split('\n');
  assert.equal(excerpt.length, MAX_EXCERPT_LINES + 50);
  assert.match(excerpt[0], /c0$/);
  assert.match(excerpt.at(-1)!, /c249$/);
});

test('chosen entries come with the usual excerpt, in log order and without duplicates', () => {
  const records = withKeys(
    [
      line(90, 'info', 'old.chosen'),
      line(80, 'info', 'old.other'),
      line(50, 'warn', 'old.warn'),
      line(5, 'debug', 'recent.debug'),
      line(3, 'info', 'recent.info'),
      line(1, 'error', 'recent.error'),
    ]
      .map(parsedRecord)
      .filter((r) => r !== null),
  );
  const keys = [records[0].key, records[5].key];
  const excerpt = excerptOfKeys(records, keys, NOW).split('\n');
  assert.deepEqual(
    excerpt.map((l) => l.split(' ').at(-1)),
    ['old.chosen', 'old.warn', 'recent.info', 'recent.error'],
  );
});

test('without chosen entries the excerpt is the usual one', () => {
  const lines = [
    ...Array.from({ length: PROBLEMS_KEPT + 5 }, (_, i) => line(100 - i, 'error', `e${i}`)),
    line(2, 'info', 'recent.info'),
  ];
  const records = withKeys(lines.map(parsedRecord).filter((r) => r !== null));
  assert.equal(excerptOfKeys(records, [], NOW), logExcerpt(lines, NOW));
});

test('the text of a conversation never gets into an excerpt, also when its entry was chosen', () => {
  const lines = [
    line(3, 'info', 'call.started'),
    line(2, 'debug', 'call.sent', { content: 'MARKER' }),
    line(1, 'warn', 'odd.warn', { content: 'MARKER' }),
  ];
  const records = withKeys(lines.map(parsedRecord).filter((r) => r !== null));
  const keys = records.map((r) => r.key);
  for (const excerpt of [excerptOfKeys(records, keys, NOW), logExcerpt(lines, NOW)]) {
    assert.match(excerpt, /call\.started$/);
    assert.doesNotMatch(excerpt, /MARKER|call\.sent|odd\.warn/);
  }
});
