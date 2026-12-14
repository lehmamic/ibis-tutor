import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkProblem, cleanCheck, cleanReading, isMathSubject, mayHoldMath, needsCheck } from './mathContent.ts';
import type { TaskCheck, TaskKind } from './types.ts';

test('maths is known by its id or by its name', () => {
  const names = ['Mathematik', 'Mathe', 'Math', 'Maths', 'Kopfrechnen', 'Algebra'].map((name) => ({ name }));
  for (const subject of [{ id: 'ma' }, { id: 'x1', name: 'Geometrie' }, ...names])
    assert.equal(isMathSubject(subject), true, JSON.stringify(subject));
  for (const subject of [{ id: 'fr', name: 'Französisch' }, { id: 'gy' }, {}, { name: '' }])
    assert.equal(isMathSubject(subject), false, JSON.stringify(subject));
});

test('maths always needs a check, the Gymi only for numbers and figures, other subjects never', () => {
  assert.equal(needsCheck({ id: 'ma' }, 'word'), true);
  assert.equal(needsCheck({ id: 'gy' }, 'number'), true);
  assert.equal(needsCheck({ name: 'Gymi-Vorbereitung' }, 'representation'), true);
  assert.equal(needsCheck({ id: 'gy' }, 'word'), false);
  assert.equal(needsCheck({ id: 'fr', name: 'Französisch' }, 'number'), false);
});

test('maths, the Gymi and a subject nobody knows yet may hold maths, a known other subject does not', () => {
  for (const subject of [{ id: 'ma' }, { id: 'gy' }, { name: 'Gymi-Vorbereitung' }, {}, { id: '', name: ' ' }])
    assert.equal(mayHoldMath(subject), true, JSON.stringify(subject));
  for (const subject of [{ id: 'fr' }, { id: 'fr', name: 'Französisch' }, { name: 'Deutsch' }])
    assert.equal(mayHoldMath(subject), false, JSON.stringify(subject));
});

test('a check must be there and agree with the solution of a number or a choice', () => {
  const problem = (kind: TaskKind, solution: string, result?: string) => {
    const check: TaskCheck | undefined = result === undefined ? undefined : { way: 'reverse', result };
    return checkProblem({ kind, solutions: [solution], check });
  };
  assert.equal(problem('number', '0.5'), 'missing');
  assert.equal(problem('number', '0.5', '0.50'), null);
  assert.equal(problem('number', '0.5', '0.6'), 'mismatch');
  assert.equal(problem('choice', 'drei Viertel', ' Drei  viertel'), null);
  assert.equal(problem('choice', 'drei Viertel', 'ein Viertel'), 'mismatch');
  assert.equal(problem('word', 'Rechteck', 'vier rechte Winkel'), null);
  assert.equal(problem('representation', 'A = 2.5', '2.5'), null);
});

test('a task from a damaged file without solutions never agrees with its check', () => {
  const check: TaskCheck = { way: 'reverse', result: '7' };
  for (const kind of ['number', 'choice'] as const)
    assert.equal(checkProblem({ kind, check } as Parameters<typeof checkProblem>[0]), 'mismatch');
});

test('a check keeps only known ways with a result, and script only when it is true', () => {
  assert.deepEqual(cleanCheck({ way: 'substitute', result: 12, script: true }), {
    way: 'substitute',
    result: '12',
    script: true,
  });
  assert.deepEqual(cleanCheck({ way: 'secondWay', result: ' 7 ', script: 'yes' }), { way: 'secondWay', result: '7' });
  assert.equal(cleanCheck({ way: 'guess', result: '7' }), undefined);
  assert.equal(cleanCheck({ way: 'reverse', result: ' ' }), undefined);
  assert.equal(cleanCheck('checked'), undefined);
  assert.equal(cleanCheck({ way: 'reverse', result: 'x'.repeat(300) })?.result.length, 120);
});

test('a reading keeps a short note, an unknown reading is dropped with its note', () => {
  assert.deepEqual(cleanReading({ reading: 'unsure', readingNote: ' 1 oder 7 ' }), {
    reading: 'unsure',
    readingNote: '1 oder 7',
  });
  assert.deepEqual(cleanReading({ reading: 'clear' }), { reading: 'clear' });
  assert.deepEqual(cleanReading({ reading: 'maybe', readingNote: 'x' }), {});
  assert.equal(cleanReading({ reading: 'unsure', readingNote: 'x'.repeat(300) }).readingNote?.length, 160);
});
