// checkAnswer.test.ts – The answer check: a choice, a number, a word and what is wrong with it.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkAnswer, checkNumber, checkWord } from './checkAnswer.ts';

test('checkWord recognises typical mistakes', () => {
  assert.equal(checkWord('la soeur', ['la sœur']).ok, true);
  assert.equal(checkWord('l oncle', ["l'oncle"]).ok, true);
  assert.equal(checkWord('le frére', ['le frère']).tag, 'Akzent');
  assert.equal(checkWord('la grand mère', ['la grand-mère']).tag, 'Bindestrich');
  assert.equal(checkWord('frère', ['le frère']).tag, 'Begleiter fehlt');
  assert.equal(checkWord('mon cousine', ['ma cousine']).tag, 'Begleiter verwechselt');
});

test('checkNumber accepts comma and trailing zeros', () => {
  assert.equal(checkNumber('1,40', '1.4').ok, true);
  assert.equal(checkNumber('0.098', '0.1').ok, false);
});

test('the check: a choice is its first solution, a number allows comma and point, a word says what is wrong', () => {
  assert.equal(checkAnswer({ kind: 'choice', solutions: ['b', 'a'] }, 'b').ok, true);
  assert.equal(checkAnswer({ kind: 'choice', solutions: ['b', 'a'] }, 'a').ok, false);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, '1,40').ok, true);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, ' 1.4 ').ok, true);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, '1.5').ok, false);
  const accent = checkAnswer({ kind: 'word', solutions: ['la mère'] }, 'la mere');
  assert.deepEqual([accent.ok, accent.tag], [false, 'Akzent']);
  assert.equal(checkAnswer({ kind: 'word', solutions: ['la mère'] }, 'le mère').tag, 'Begleiter verwechselt');
});
