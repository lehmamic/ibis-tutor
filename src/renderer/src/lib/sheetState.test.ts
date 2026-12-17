import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { WorksheetListItem } from '../../../shared/views/worksheets.ts';
import { missingText, numberRanges, sheetLine, sheetState, subjectFolder } from './sheetState.ts';

const item = (over: Partial<WorksheetListItem>): WorksheetListItem => ({
  id: 'ws-1',
  code: 'A2B',
  subject: 'fr',
  title: 'Blatt',
  test: false,
  tasks: [],
  created: '2026-12-01',
  status: 'created',
  free: false,
  open: true,
  reading: false,
  missing: [],
  ...over,
});

test('the state follows the sheet from made to checked, and reading wins while Ibis reads', () => {
  assert.equal(sheetState(item({})), 'created');
  assert.equal(sheetState(item({ printedAt: '2026-12-02' })), 'printed');
  assert.equal(sheetState(item({ status: 'returned', reading: true })), 'reading');
  assert.equal(sheetState(item({ status: 'checked' })), 'checked');
  assert.equal(sheetState(item({ status: 'checked', reading: true })), 'reading');
});

test('missing task numbers read as short ranges', () => {
  assert.equal(numberRanges([12, 7, 8, 9, 11]), '7–9, 11–12');
  assert.equal(missingText([4]), 'Aufgabe 4 fehlt auf den Fotos.');
  assert.equal(missingText([7, 8, 9, 10, 11, 12]), 'Aufgaben 7–12 fehlen auf den Fotos.');
});

test('a row says the score of a checked sheet, else its state', () => {
  assert.equal(
    sheetLine(item({ status: 'checked', score: { right: 9, total: 12, unsure: 2 } })),
    '9 von 12 richtig, 2 offen',
  );
  assert.equal(sheetLine(item({ printedAt: 'x' })), 'gedruckt');
  assert.equal(sheetLine(item({ status: 'returned', reading: true })), 'Ibis liest dein Blatt …');
});

test('the subject folder groups sheets by topic in topic order, mixed sheets last', () => {
  const groups = subjectFolder(
    [item({ id: 'ws-a' }), item({ id: 'ws-b', currentTopicId: 'tp-2' }), item({ id: 'ws-c', currentTopicId: 'tp-1' })],
    [
      { id: 'tp-1', name: 'Familie' },
      { id: 'tp-2', name: 'Zahlen' },
      { id: 'tp-3', name: 'Leer' },
    ],
  );
  assert.deepEqual(
    groups.map((g) => [g.title, g.sheets.map((s) => s.id)]),
    [
      ['Familie', ['ws-c']],
      ['Zahlen', ['ws-b']],
      ['Gemischt', ['ws-a']],
    ],
  );
});
