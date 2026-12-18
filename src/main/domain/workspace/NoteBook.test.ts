import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NoteBook } from './NoteBook.ts';

test('notes are kept for the kid or a subject, changed and removed', () => {
  const book = NoteBook.restore('kim', []);
  book.add(undefined, 'Lernt am liebsten am Morgen.', 'parents', { id: 'n-1', now: 'd1' });
  book.add('fr', 'Mag Lieder.', 'ibis', { id: 'n-2', now: 'd1' });
  assert.throws(() => book.add('fr', '  ', 'ibis', { id: 'n-3', now: 'd1' }), /Empty note/);
  assert.deepEqual(
    book.list('fr').map((n) => n.id),
    ['n-1', 'n-2'],
  );
  assert.deepEqual(
    book.list('ma').map((n) => n.id),
    ['n-1'],
  );
  assert.equal(book.update('n-2', 'Mag Lieder und Reime.', 'd2', 'ibis').updated, 'd2');
  assert.throws(() => book.update('n-1', 'Abends.', 'd2', 'ibis'), /from the parents/);
  assert.equal(book.update('n-2', 'Mag Reime.', 'd2', 'parents').text, 'Mag Reime.');
  assert.equal(book.correct('n-2', undefined, 'Mag Reime.', 'd3').subject, undefined);
  assert.deepEqual(
    book.list('ma').map((n) => n.id),
    ['n-1', 'n-2'],
  );
  assert.equal(book.correct('n-2', 'fr', 'Mag Reime.', 'd3').subject, 'fr');
  book.remove('n-1');
  assert.throws(() => book.update('n-1', 'x', 'd3', 'parents'), /Unknown note/);
  assert.equal(book.toFiles().notes.length, 1);
});

const FEEDBACK = { reason: 'otherWay', sheetId: 'ws-1', code: 'A2B', n: 3 } as const;
const PLACE = { subject: 'ma', topicId: 'tp-m' };

test('feedback of the kid is a note that only the kid and the parents change, and Ibis hears of it', () => {
  const book = NoteBook.restore('kim', []);
  assert.throws(() => book.addFeedback(PLACE, FEEDBACK, ' ', { id: 'n-1', now: 'd1' }), /needs the way/);
  const note = book.addFeedback(PLACE, FEEDBACK, 'Mit dem Zahlenstrahl.', { id: 'n-1', now: 'd1' });
  assert.deepEqual([note.by, note.topicId, note.feedback], ['kid', 'tp-m', FEEDBACK]);
  assert.throws(() => book.update('n-1', 'x', 'd2', 'ibis'), /feedback from the kid/);
  assert.equal(book.changeFeedback('n-1', 'Mit dem Meter.', 'd2').updated, 'd2');
  book.removeFeedback('n-1');
  assert.deepEqual(book.list(), []);
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['SheetFeedbackGiven', 'SheetFeedbackChanged', 'SheetFeedbackRemoved'],
  );
});

test('an edit by the parents keeps the feedback, and the topic unless the subject changes', () => {
  const book = NoteBook.restore('kim', []);
  book.addFeedback(PLACE, FEEDBACK, 'Mit dem Zahlenstrahl.', { id: 'n-1', now: 'd1' });
  const same = book.correct('n-1', 'ma', 'Mit dem Meter.', 'd2');
  assert.deepEqual([same.topicId, same.feedback], ['tp-m', FEEDBACK]);
  const moved = book.correct('n-1', undefined, 'Mit dem Meter.', 'd3');
  assert.deepEqual([moved.topicId, moved.feedback], [undefined, FEEDBACK]);
});

test('the kid cannot change a note that is no feedback of its own', () => {
  const book = NoteBook.restore('kim', []);
  book.add('ma', 'Rechnet gern.', 'parents', { id: 'n-1', now: 'd1' });
  assert.throws(() => book.changeFeedback('n-1', 'x', 'd2'), /only its own/);
  assert.throws(() => book.removeFeedback('n-1'), /only its own/);
});
