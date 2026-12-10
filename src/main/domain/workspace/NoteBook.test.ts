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
