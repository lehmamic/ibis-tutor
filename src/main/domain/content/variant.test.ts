import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task } from './types.ts';
import { cleanTask, makeVariant } from './variant.ts';

const raw = { kind: 'word', question: ['Setz die Satzzeichen'], solutions: ['Bonjour, Paul.'] };

test('a word task keeps only known strict forms, once each', () => {
  assert.deepEqual(cleanTask({ ...raw, strict: ['punctuation', 'shouting', 'punctuation', 3] })?.strict, [
    'punctuation',
  ]);
  assert.equal(cleanTask({ ...raw, strict: 'punctuation' })?.strict, undefined);
  assert.equal(cleanTask(raw)?.strict, undefined);
  assert.equal(
    cleanTask({ kind: 'number', question: ['1+1'], solutions: ['2'], strict: ['punctuation'] })?.strict,
    undefined,
  );
});

test('a variant practises the same form as its base', () => {
  const base = { ...cleanTask({ ...raw, strict: ['punctuation'] })!, id: 't-1', subject: 'fr' } as Task;
  const variant = makeVariant(base, { question: ['Noch einmal'], solutions: ['Salut, Marie.'], hint: '', explain: '' });
  assert.deepEqual(variant.strict, ['punctuation']);
});
