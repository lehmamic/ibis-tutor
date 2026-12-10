import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MissionBook } from './MissionBook.ts';

const parts = { why: 'Ich will in Paris einkaufen.', success: ['Ich bestelle ein Croissant.'], notNow: [], frame: [] };

test('a first mission is saved and replaces nothing; a second one returns the one it replaced', () => {
  const book = MissionBook.restore('kim', {});
  assert.equal(book.confirm('fr', parts, 'kid', '2026-12-10'), undefined);
  assert.equal(book.forSubject('fr')?.why, parts.why);
  const before = book.confirm('fr', { ...parts, why: 'Gymiprüfung' }, 'parents', '2026-12-11');
  assert.equal(before?.why, parts.why);
  assert.deepEqual(book.toFiles().missions.fr, {
    ...parts,
    why: 'Gymiprüfung',
    confirmedBy: 'parents',
    updated: '2026-12-11',
  });
});

test('a mission needs a why and a line of success, and long lists are cut', () => {
  const book = MissionBook.restore('kim', {});
  assert.throws(() => book.confirm('fr', { ...parts, why: ' ' }, 'kid', '2026-12-10'), /needs a why/);
  assert.throws(() => book.confirm('fr', { ...parts, success: [''] }, 'kid', '2026-12-10'), /success/);
  book.confirm('fr', { ...parts, notNow: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, 'kid', '2026-12-10');
  assert.equal(book.forSubject('fr')?.notNow.length, 5);
});

test('«Später» is kept only while there is no mission', () => {
  const book = MissionBook.restore('kim', {});
  book.postpone('fr', '2026-12-10');
  assert.equal(book.postponedOn('fr'), '2026-12-10');
  assert.equal(book.forSubject('fr'), undefined);
  book.confirm('fr', parts, 'kid', '2026-12-12');
  book.postpone('fr', '2026-12-13');
  assert.equal(book.postponedOn('fr'), undefined);
  assert.equal(book.forSubject('fr')?.why, parts.why);
});
