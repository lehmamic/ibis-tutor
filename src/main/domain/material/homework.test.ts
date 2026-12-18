import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openHomework, repeatsHomework, usableReading } from './homework.ts';
import type { Job } from './types.ts';

const homework = (created: string, change: Partial<Job> = {}) => ({
  kind: 'photo-reading' as const,
  created,
  homework: { reading: { tasks: [{ n: '1', question: '3.4 + 2.75 =', reading: 'clear' as const }] } },
  ...change,
});

test('the same numbers are the same exercise, in any order, with other words or another decimal sign', () => {
  const open = ['3.4 + 2.75 ='];
  assert.equal(repeatsHomework('3.4 + 2.75 = ?', open), true);
  assert.equal(repeatsHomework('2.75 + 3.40', open), true);
  assert.equal(repeatsHomework('1) Rechne 3,4 plus 2,75.', open), true);
  assert.equal(repeatsHomework(['Rechne:', { big: '3.4 + 2.75' }], open), true);
  assert.equal(repeatsHomework('3.4 + 2.85 = ?', open), false);
  assert.equal(repeatsHomework('3.4 + 2.75 + 1 = ?', open), false);
  assert.equal(repeatsHomework('5 + 6', ['a) 3 + 4 =\nb) 5 + 6 =']), true);
  assert.equal(repeatsHomework("1'200 : 4", ['1200 : 4']), true);
});

test('with fewer than two numbers only the same text is the same exercise', () => {
  const open = ['Was ist die Hälfte von 48?', 'Zeichne ein Quadrat.'];
  assert.equal(repeatsHomework('was ist die Hälfte von 48', open), true);
  assert.equal(repeatsHomework('Was ist das Doppelte von 48?', open), false);
  assert.equal(repeatsHomework('Zeichne ein  Quadrat', open), true);
  assert.equal(repeatsHomework('', open), false);
  assert.equal(repeatsHomework('3 + 4', []), false);
});

test('the same words in another order are the same exercise, and a decimal number stays whole', () => {
  const open = ['Runde auf Zehntel: 3.47'];
  assert.equal(repeatsHomework('Runde 3,47 auf Zehntel.', open), true);
  assert.equal(repeatsHomework('Runde 47.3 auf Zehntel.', open), false);
});

test('a text that holds the calculation next to its result repeats the homework', () => {
  const open = ['3.4 + 2.75 ='];
  assert.equal(repeatsHomework('3.4 + 2.75 = 6.15', open), true);
  assert.equal(repeatsHomework('Schau gut hin. Es gilt 3.4 + 2.75 = 6.15. Fertig!', open), true);
  assert.equal(repeatsHomework('3.4 + 2.75 + 1 = 7.15', open), false);
  assert.equal(repeatsHomework('5 + 6 = 11', ['3 + 4 =; 5 + 6 =']), true);
  assert.equal(repeatsHomework('Umfang = 5 cm', ['Rechteck: Länge = 12 cm, Breite = 5 cm']), false);
});

test('a reading can be used only while it waits or is approved', () => {
  const { homework: content } = homework('2026-12-01T08:00:00.000Z');
  for (const status of ['waiting', 'approved'] as const)
    assert.equal(usableReading({ status, homework: content }), content.reading);
  for (const status of ['running', 'failed', 'rejected'] as const)
    assert.equal(usableReading({ status, homework: content }), undefined);
});

test('homework is open when it was shown since the given day', () => {
  const jobs = [homework('2026-12-01T08:00:00.000Z')];
  assert.deepEqual(openHomework(jobs, '2026-12-01'), ['3.4 + 2.75 =']);
  assert.deepEqual(openHomework(jobs, '2026-11-20'), ['3.4 + 2.75 =']);
  assert.deepEqual(openHomework(jobs, '2026-12-02'), []);
});

test('rejected homework stays open; other jobs and an unread photo hold none', () => {
  const day = '2026-12-01T08:00:00.000Z';
  const jobs = [
    homework(day, { status: 'rejected' }),
    homework(day, { kind: 'material' }),
    homework(day, { homework: { ask: 'Nummer 3' } }),
  ];
  assert.deepEqual(openHomework(jobs, '2026-12-01'), ['3.4 + 2.75 =']);
});
