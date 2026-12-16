import assert from 'node:assert/strict';
import { test } from 'node:test';

import { RuleError } from '../RuleError.ts';
import { currentVersion, type NewVersion, ReferenceBook } from './ReferenceBook.ts';
import type { ReferenceDraft } from './types.ts';

const source = { materialId: 'm-1' };
const draft = (title: string, materialId = 'm-1'): ReferenceDraft => ({
  title,
  mainSource: { materialId, label: 'Buch' },
  blocks: [{ type: 'rule', text: 'Merksatz', source: { materialId } }],
  missing: [],
  dropped: 0,
});
const version = (jobId: string, over: Partial<NewVersion> = {}): NewVersion => ({
  id: 'rf-1',
  subject: 'ma',
  topicId: 'tp-a',
  draft: draft('Brüche'),
  jobId,
  created: `2026-12-1${jobId.slice(-1)}`,
  by: 'parents',
  lessonIds: [],
  restart: false,
  ...over,
});
const onA = (id: string) => id === 'tp-a';

test('the first version makes the sheet, later versions add to it and keep the older ones', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1', { lessonIds: ['l-1'] }), onA);
  const sheet = book.addVersion(version('j-2', { id: 'rf-2', draft: draft('Brüche II'), lessonIds: ['l-2'] }), onA);
  assert.equal(sheet?.id, 'rf-1');
  assert.deepEqual(
    sheet.versions.map((v) => [v.version, v.title]),
    [
      [1, 'Brüche'],
      [2, 'Brüche II'],
    ],
  );
  assert.equal(currentVersion(sheet!)?.title, 'Brüche II');
  assert.deepEqual([...book.covered(onA)].sort(), ['l-1', 'l-2']);
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['ReferenceUpdated', 'ReferenceUpdated'],
  );
});

test('a job adds its version once', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1'), onA);
  book.addVersion(version('j-1'), onA);
  assert.equal(book.ofTopic(onA)?.versions.length, 1);
});

test('withdrawn material withdraws the sheets that cite it; only a restart brings the sheet back', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1'), onA);
  book.addVersion(
    version('j-2', { id: 'rf-2', topicId: 'tp-b', draft: draft('Andere', 'm-2') }),
    (id) => id === 'tp-b',
  );
  assert.deepEqual(book.withdrawCiting(source.materialId), ['rf-1']);
  assert.throws(() => book.ready(onA), RuleError);
  assert.equal(book.ready((id) => id === 'tp-b').id, 'rf-2');
  assert.equal(book.addVersion(version('j-3'), onA), null);
  assert.throws(() => book.ready(onA), RuleError);
  book.addVersion(version('j-4', { restart: true }), onA);
  assert.equal(book.ready(onA).status, 'ready');
});

test('a withdrawn sheet covers no lesson, so a restart takes all of them again', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1', { lessonIds: ['l-1'] }), onA);
  book.withdraw('rf-1');
  assert.deepEqual([...book.covered(onA)], []);
});

test('a withdrawn lesson withdraws the sheets whose versions list it', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1', { lessonIds: ['l-1'] }), onA);
  book.addVersion(version('j-2', { id: 'rf-2', topicId: 'tp-b', lessonIds: ['l-2'] }), (id) => id === 'tp-b');
  book.takeEvents();
  assert.deepEqual(book.withdrawListing('l-1'), ['rf-1']);
  assert.deepEqual(book.withdrawListing('l-1'), []);
  assert.equal(book.ready((id) => id === 'tp-b').id, 'rf-2');
  assert.deepEqual(
    book.takeEvents().map((e) => e.type),
    ['ReferenceWithdrawn'],
  );
});

test('a lesson listed by an older version still withdraws the sheet', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1', { lessonIds: ['l-1'] }), onA);
  book.addVersion(version('j-2', { lessonIds: ['l-2'] }), onA);
  assert.deepEqual(book.withdrawListing('l-1'), ['rf-1']);
  assert.throws(() => book.ready(onA), RuleError);
});

test('after a topic merge a withdrawn sheet written later does not hide the ready one', () => {
  const book = ReferenceBook.restore('k', []);
  const merged = (id: string) => id === 'tp-a' || id === 'tp-b';
  book.addVersion(version('j-1', { lessonIds: ['l-1'] }), onA);
  book.addVersion(version('j-2', { id: 'rf-2', topicId: 'tp-b', lessonIds: ['l-2'] }), (id) => id === 'tp-b');
  book.withdraw('rf-2');
  assert.equal(book.ofTopic(merged)?.id, 'rf-1');
  assert.equal(book.ready(merged).id, 'rf-1');
  assert.deepEqual([...book.covered(merged)], ['l-1']);
  assert.equal(book.addVersion(version('j-3', { lessonIds: ['l-3'] }), merged)?.id, 'rf-1');
});

test('the parents withdraw a sheet once', () => {
  const book = ReferenceBook.restore('k', []);
  book.addVersion(version('j-1'), onA);
  assert.ok(book.withdraw('rf-1'));
  assert.ok(!book.withdraw('rf-1'));
  assert.ok(!book.withdraw('nope'));
});
