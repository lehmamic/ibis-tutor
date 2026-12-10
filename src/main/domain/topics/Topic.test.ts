import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic } from '../../../../test/fakes/topics.ts';
import { canonical, cleanName, joinObjectives, sameName } from './Topic.ts';

test('topic names match without case and accents, and are cleaned and cut', () => {
  assert.equal(sameName('Unité', 'unite'), true);
  assert.equal(sameName('Brüche', 'Bruche'), true);
  assert.equal(sameName('Unité', 'Unité 2'), false);
  assert.equal(cleanName('  Dezimal   zahlen '), 'Dezimal zahlen');
  assert.equal(cleanName('x'.repeat(50)).length, 40);
  assert.equal(cleanName(undefined), '');
});

test('a merged id leads to the live topic; a cycle or a missing id leads to none', () => {
  const topics = [
    topic('a', 'fr', { mergedInto: 'b' }),
    topic('b', 'fr', { mergedInto: 'c' }),
    topic('c'),
    topic('loop1', 'fr', { mergedInto: 'loop2' }),
    topic('loop2', 'fr', { mergedInto: 'loop1' }),
  ];
  assert.equal(canonical(topics, 'a')?.id, 'c');
  assert.equal(canonical(topics, 'c')?.id, 'c');
  assert.equal(canonical(topics, 'loop1'), undefined);
  assert.equal(canonical(topics, 'missing'), undefined);
  assert.equal(canonical(topics, undefined), undefined);
});

test('objectives differ by accents but not by case', () => {
  assert.deepEqual(joinObjectives(['Ich kann zählen.'], ['Ich kann zahlen.', 'ich kann ZÄHLEN.', ' ', 7]), [
    'Ich kann zählen.',
    'Ich kann zahlen.',
    '7',
  ]);
});
