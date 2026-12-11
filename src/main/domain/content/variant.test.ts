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

const line = {
  template: {
    name: 'Zahlenstrahl',
    size: [100, 30],
    alt: 'Zahlenstrahl mit Pfeil bei {v}',
    params: { v: { type: 'number', min: 0, max: 10, step: 0.1 } },
    draw: [{ type: 'arrow', from: ['v * 10', 5], to: ['v * 10', 20] }],
    answers: [{ type: 'input', id: 'a', label: 'A', at: ['v * 10', 3], kind: 'number', answer: 'v' }],
  },
  values: { v: 2.5 },
};

test('free svg from Claude is dropped, a representation with answers makes a representation task', () => {
  const t = cleanTask({
    kind: 'number',
    question: ['Welche Zahl?'],
    solutions: ['9'],
    representation: line,
    graphic: { type: 'svg', svg: '<svg></svg>', alt: 'x' },
  });
  assert.equal(t?.kind, 'representation');
  assert.deepEqual(t?.solutions, ['A = 2.5']);
  assert.equal(t && 'graphic' in t, false);
});

test('a task with a broken representation is dropped', () => {
  assert.equal(cleanTask({ kind: 'number', question: ['?'], representation: { ...line, values: { v: 99 } } }), null);
});

test('a variant keeps the template and changes only the values', () => {
  const base = {
    ...cleanTask({ question: ['Welche Zahl?'], representation: line })!,
    id: 't-2',
    subject: 'ma',
  } as Task;
  const variant = makeVariant(base, { question: ['Und hier?'], values: { v: 7.3 }, hint: '', explain: '' });
  assert.deepEqual(variant.representation?.template, base.representation?.template);
  assert.deepEqual(variant.representation?.values, { v: 7.3 });
  assert.deepEqual(variant.solutions, ['A = 7.3']);
  assert.throws(() => makeVariant(base, { question: ['?'], values: { v: 12 }, hint: '', explain: '' }), /values/);
});
