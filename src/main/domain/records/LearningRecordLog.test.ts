import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatNumber, LearningRecordLog, parseNumber } from './LearningRecordLog.ts';

const understood = { subject: 'fr', kind: 'understood' as const, title: 'Begleiter', text: 'Kennt le und la.' };

test('records are numbered by the app and written as LR-0001', () => {
  const log = LearningRecordLog.restore('kim', []);
  assert.equal(log.add(understood, 'ibis', 'd1').number, 1);
  assert.equal(log.add({ ...understood, topicIds: ['tp-a', 'tp-a'] }, 'ibis', 'd1').topicIds.length, 1);
  assert.equal(formatNumber(2), 'LR-0002');
  assert.equal(parseNumber('LR-0012'), 12);
  assert.equal(parseNumber('7'), 7);
  assert.equal(parseNumber('LR-x'), undefined);
});

test('a record supersedes an active one of the same subject; nothing is deleted', () => {
  const log = LearningRecordLog.restore('kim', []);
  log.add(understood, 'ibis', 'd1');
  log.add({ ...understood, kind: 'misconceptionCorrected', text: 'Jetzt auch les.' }, 'ibis', 'd2', 1);
  assert.deepEqual(
    log.list().map((r) => [r.number, r.supersededBy]),
    [
      [1, 2],
      [2, undefined],
    ],
  );
  assert.deepEqual(
    log.list({ activeOnly: true }).map((r) => r.number),
    [2],
  );
  assert.throws(() => log.add(understood, 'ibis', 'd3', 1), /superseded by LR-0002 already/);
  assert.throws(() => log.add({ ...understood, subject: 'ma' }, 'ibis', 'd3', 2), /another subject/);
  assert.throws(() => log.add(understood, 'ibis', 'd3', 9), /Unknown learning record LR-0009/);
});

test('a «wobbling» record replaces a secure one and is never written alone', () => {
  const log = LearningRecordLog.restore('kim', []);
  log.add(understood, 'ibis', 'd1');
  const wobbling = { ...understood, kind: 'wobbling' as const, title: 'Wackelt wieder', text: 'Le und la wackeln.' };
  assert.throws(() => log.add(wobbling, 'ibis', 'd2'), /send supersedes/);
  assert.equal(log.add(wobbling, 'ibis', 'd2', 1).kind, 'wobbling');
  assert.deepEqual(
    log.list().map((r) => [r.kind, r.supersededBy]),
    [
      ['understood', 2],
      ['wobbling', undefined],
    ],
  );
});

test('only the app writes missionChanged, and a record needs a title and a text', () => {
  const log = LearningRecordLog.restore('kim', []);
  assert.throws(() => log.add({ ...understood, kind: 'missionChanged' }, 'ibis', 'd1'), /written by the app/);
  assert.throws(() => log.add({ ...understood, kind: 'guess' as never }, 'ibis', 'd1'), /kind is one of/);
  assert.throws(() => log.add({ ...understood, text: '' }, 'ibis', 'd1'), /title and a text/);
  assert.equal(log.add({ ...understood, kind: 'missionChanged' }, 'app', 'd1').kind, 'missionChanged');
});

test('the parents correct the texts, the number stays', () => {
  const log = LearningRecordLog.restore('kim', []);
  log.add({ ...understood, evidence: 'Blatt 3' }, 'ibis', 'd1');
  const fixed = log.correct(1, { text: 'Kennt le, la und les.', evidence: '' });
  assert.deepEqual([fixed.number, fixed.text, fixed.evidence], [1, 'Kennt le, la und les.', undefined]);
  assert.throws(() => log.correct(1, { title: '' }), /title and a text/);
});

test('prior knowledge names its items, and only active records count', () => {
  const log = LearningRecordLog.restore('kim', []);
  const known = { subject: 'fr', kind: 'priorKnowledge' as const, title: 'Kann schon', text: 'Viele Wörter.' };
  log.add({ ...known, itemIds: ['w-1', 'w-2', 'w-1'] }, 'ibis', 'd1');
  log.add({ ...understood, itemIds: ['w-9'] }, 'ibis', 'd1');
  assert.deepEqual(log.list()[0].itemIds, ['w-1', 'w-2']);
  assert.deepEqual([...log.priorKnowledgeItems()], ['w-1', 'w-2']);
  log.add({ ...known, itemIds: ['w-3'] }, 'ibis', 'd2', 1);
  assert.deepEqual([...log.priorKnowledgeItems()], ['w-3']);
});
