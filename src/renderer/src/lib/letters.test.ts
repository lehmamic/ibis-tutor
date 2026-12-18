import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Word } from '../../../shared/views/content.ts';
import { eraseAt, insertAt, keysFor } from './letters.ts';

const word = (answer: string, answerLang = 'el-GR'): Word => ({
  id: answer,
  subject: 'gr',
  question: 'der Wald',
  answer,
  questionLang: 'de-CH',
  answerLang,
});

test('a Latin language offers its special characters, without any there is no bar', () => {
  assert.deepEqual(keysFor({ tag: 'fr-FR', name: 'Französisch', script: 'Latn', letters: ['é'] }, []), {
    kind: 'letters',
    letters: ['é'],
  });
  assert.equal(keysFor({ tag: 'it-IT', name: 'Italienisch', script: 'Latn' }, []), null);
  assert.equal(keysFor(undefined, []), null);
});

test('another script gets a keyboard: its rows, else its letters, else those of the approved words', () => {
  const greek = { tag: 'el-GR', name: 'Griechisch', script: 'Grek' };
  assert.deepEqual(keysFor({ ...greek, keyboard: ['ςε', 'ασ'], letters: ['ά'] }, []), {
    kind: 'keyboard',
    rows: [
      ['ς', 'ε'],
      ['α', 'σ'],
    ],
  });
  assert.deepEqual(keysFor({ ...greek, letters: [...'αβγδεζηθικλμ'] }, []), {
    kind: 'keyboard',
    rows: [[...'αβγδεζηθικλ'], ['μ']],
  });
  assert.deepEqual(keysFor(greek, [word('Το δάσος'), word('le bois', 'fr-FR')]), {
    kind: 'keyboard',
    rows: [['ά', 'δ', 'ο', 'σ', 'ς', 'τ']],
  });
  assert.equal(keysFor(greek, []), null);
});

test('a letter goes in at the cursor or over the selection', () => {
  assert.deepEqual(insertAt('mre', 1, 1, 'è'), { value: 'mère', caret: 2 });
  assert.deepEqual(insertAt('mere', 1, 2, 'è'), { value: 'mère', caret: 2 });
});

test('erasing takes one whole letter before the cursor, or the selection', () => {
  assert.deepEqual(eraseAt('ab', 1, 1), { value: 'b', caret: 0 });
  assert.deepEqual(eraseAt('а\u0301б', 2, 2), { value: 'б', caret: 0 });
  assert.deepEqual(eraseAt('abcd', 1, 3), { value: 'ad', caret: 1 });
  assert.deepEqual(eraseAt('ab', 0, 0), { value: 'ab', caret: 0 });
});
