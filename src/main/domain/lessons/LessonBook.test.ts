import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LessonBook, type NewLesson } from './LessonBook.ts';

const source = { materialId: 'm1' };
const fresh = (id: string, extra: Partial<NewLesson> = {}): NewLesson => ({
  id,
  subject: 'ma',
  topicId: 'tp-1',
  jobId: 'j1',
  created: '2026-12-16T08:00:00Z',
  by: 'parents',
  title: 'Brüche',
  objective: 'Brüche addieren',
  purpose: 'Für die Prüfung.',
  afterwards: 'Brüche addieren.',
  mainSource: { ...source, label: 'Buch' },
  blocks: [
    { type: 'text', text: 'Erklärung', source },
    { type: 'question', kind: 'number', question: ['1+1'], solutions: ['2'], explain: '', source },
    { type: 'question', kind: 'number', question: ['2+2'], solutions: ['4'], explain: '', source },
  ],
  missing: [],
  dropped: 0,
  ...extra,
});
const onTopic = (id: string) => id === 'tp-1';

test('a lesson is added once, ready, and announced', () => {
  const book = LessonBook.restore('k1', []);
  book.add(fresh('l1'));
  book.add(fresh('l1'));
  assert.equal(book.list().length, 1);
  assert.equal(book.ready('l1').status, 'ready');
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['LessonReady'],
  );
});

test('a lesson matches by objective and focus', () => {
  const book = LessonBook.restore('k1', []);
  book.add(fresh('l1'));
  book.add(fresh('l2', { focus: 'Kürzen' }));
  assert.equal(book.matching(onTopic, { objective: 'brüche addieren' })?.id, 'l1');
  assert.equal(book.matching(onTopic, { objective: 'Brüche addieren', focus: 'kürzen' })?.id, 'l2');
  assert.equal(book.matching(onTopic, { objective: 'Anderes' }), undefined);
});

test('a withdrawn lesson is no longer ready', () => {
  const book = LessonBook.restore('k1', []);
  book.add(fresh('l1'));
  assert.ok(book.withdraw('l1'));
  assert.ok(!book.withdraw('l1'));
  assert.deepEqual(book.ofTopic(onTopic), []);
  assert.throws(() => book.ready('l1'));
});

test('questions are answered in order and the lesson ends after all are right', () => {
  const book = LessonBook.restore('k1', []);
  book.add(fresh('l1'));
  book.takeEvents();
  assert.throws(() => book.answer('l1', 2, true), /first open question/);
  book.answer('l1', 1, false);
  book.answer('l1', 1, true);
  assert.throws(() => book.finish('l1', 'now'), /open questions/);
  book.answer('l1', 2, true);
  assert.ok(book.finish('l1', 'now'));
  assert.ok(!book.finish('l1', 'later'));
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['LessonAnswered', 'LessonAnswered', 'LessonAnswered', 'LessonFinished'],
  );
});

test('withdrawing material withdraws every ready lesson that cites it, by its main source or a block', () => {
  const other = { materialId: 'm2' };
  const book = LessonBook.restore('k1', []);
  book.add(fresh('l1'));
  book.add(
    fresh('l2', {
      mainSource: { ...other, label: 'Heft' },
      blocks: [
        { type: 'text', text: 'Erklärung', source },
        { type: 'question', kind: 'number', question: ['1+1'], solutions: ['2'], explain: '', source: other },
      ],
    }),
  );
  book.add(
    fresh('l3', {
      mainSource: { ...other, label: 'Heft' },
      blocks: [{ type: 'question', kind: 'number', question: ['1+1'], solutions: ['2'], explain: '', source: other }],
    }),
  );
  book.takeEvents();
  assert.deepEqual(book.withdrawCiting('m1'), ['l1', 'l2']);
  assert.deepEqual(book.withdrawCiting('m1'), []);
  assert.deepEqual(
    book.list().map((l) => l.status),
    ['withdrawn', 'withdrawn', 'ready'],
  );
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['LessonWithdrawn', 'LessonWithdrawn'],
  );
});
