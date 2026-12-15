import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SourceNotes } from './SourceNotes.ts';

const empty = () => SourceNotes.restore('kim', { purposes: {}, gaps: [], contacts: [] });

test('a source gets one «use for» line, an empty line removes it', () => {
  const s = empty();
  assert.equal(s.setPurpose('m-1', '  Voci S. 72 '), 'Voci S. 72');
  assert.equal(s.purpose('m-1'), 'Voci S. 72');
  s.setPurpose('m-1', '');
  assert.deepEqual(s.toFiles().sources.purposes, {});
});

test('a reported gap is kept once while open and stays after it is closed', () => {
  const s = empty();
  const gap = s.reportGap('fr', 'tp-a', 'Uhrzeit', 'ibis', { id: 'gap-1', now: 'd1' });
  assert.equal(s.reportGap('fr', 'tp-a', 'uhrzeit', 'ibis', { id: 'gap-2', now: 'd2' }).id, gap.id);
  assert.throws(() => s.reportGap('fr', undefined, ' ', 'ibis', { id: 'gap-3', now: 'd2' }), /needs a text/);
  assert.equal(s.closeGap('gap-1', '2026-12-11').closed, '2026-12-11');
  assert.equal(s.gaps('fr').length, 1);
  assert.notEqual(s.reportGap('fr', 'tp-a', 'Uhrzeit', 'parents', { id: 'gap-4', now: 'd3' }).id, 'gap-1');
  assert.throws(() => s.closeGap('gap-9', 'd'), /Unknown gap/);
});

test('contacts are saved, changed and removed; general contacts belong to every subject', () => {
  const s = empty();
  s.saveContact('c-1', { role: 'teacher', name: 'Frau M.', reach: 'im Unterricht', subject: 'fr' });
  s.saveContact('c-2', { role: 'boss', name: 'Mami' });
  assert.equal(s.contacts('fr').length, 2);
  assert.equal(s.contacts('ma').length, 1);
  assert.equal(s.contacts()[1].role, 'other');
  s.saveContact('c-1', { role: 'teacher', name: 'Frau Meier', subject: 'fr' });
  assert.equal(s.contacts('fr')[0].name, 'Frau Meier');
  assert.throws(() => s.saveContact('c-3', { name: '' }), /needs a name/);
  s.removeContact('c-2');
  assert.throws(() => s.removeContact('c-2'), /Unknown contact/);
});

test('a rejected address is kept once, compared without tracking and page part; an old file has none', () => {
  const s = empty();
  assert.deepEqual(s.rejected(), []);
  s.reject('https://Example.ch/seite?utm_source=x#oben');
  s.reject('https://example.ch/seite/');
  s.reject('not an address');
  assert.deepEqual(s.toFiles().sources.rejected, ['https://example.ch/seite']);
  assert.equal(s.isRejected('https://example.ch/seite'), true);
  assert.equal(s.isRejected('https://example.ch/andere'), false);
});
