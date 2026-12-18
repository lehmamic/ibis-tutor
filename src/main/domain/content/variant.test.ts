import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task } from './types.ts';
import { baseTaskId, cleanTask, makeVariant, NO_LISTENING_VARIANT, VARIANT_NEEDS_CHECK, variantId } from './variant.ts';

const FR = { id: 'fr', name: 'Französisch' };
const MA = { id: 'ma', name: 'Mathe' };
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
  const variant = makeVariant(
    base,
    { question: ['Noch einmal'], solutions: ['Salut, Marie.'], hint: '', explain: '' },
    FR,
  );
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
  const variant = makeVariant(
    base,
    { question: ['Und hier?'], values: { v: 7.3 }, hint: '', explain: '', check: { way: 'secondWay', result: '7.3' } },
    MA,
  );
  assert.deepEqual(variant.representation?.template, base.representation?.template);
  assert.deepEqual(variant.representation?.values, { v: 7.3 });
  assert.deepEqual(variant.solutions, ['A = 7.3']);
  assert.throws(() => makeVariant(base, { question: ['?'], values: { v: 12 }, hint: '', explain: '' }, MA), /values/);
});

test('a task keeps its library link and its crop; a broken figure falls back to the crop', () => {
  const linked = cleanTask({
    kind: 'number',
    question: ['Welche Zahl?'],
    representation: { ...line, source: { id: 'rt-1', version: 2 } },
    original: 'job-1-0.png',
  });
  assert.deepEqual(linked?.representation?.source, { id: 'rt-1', version: 2 });
  assert.equal(linked?.original, 'job-1-0.png');
  const fallback = cleanTask({
    kind: 'number',
    question: ['Wo ist 40?'],
    solutions: ['40'],
    representation: { ...line, values: { v: 99 } },
    original: 'job-1-1.png',
  });
  assert.deepEqual([fallback?.representation, fallback?.original], [undefined, 'job-1-1.png']);
  assert.equal(
    cleanTask({ kind: 'number', question: ['?'], solutions: ['1'], original: '../x.png' })?.original,
    undefined,
  );
  const base = { ...linked!, id: 't-1', subject: 'ma' } as Task;
  const variant = makeVariant(
    base,
    { question: ['Und hier?'], values: { v: 7 }, hint: '', explain: '', check: { way: 'secondWay', result: '7' } },
    MA,
  );
  assert.deepEqual(variant.representation?.source, { id: 'rt-1', version: 2 });
});

test('a task keeps its reading, its check and the steps of its hint', () => {
  const task = cleanTask({
    kind: 'number',
    question: ['3 · 4'],
    solutions: ['12'],
    hint: ['Zeichne 3 Reihen', 'Zähl eine Reihe', ''],
    reading: 'inferred',
    check: { way: 'reverse', result: '12', script: true },
  });
  assert.deepEqual(task?.hint, ['Zeichne 3 Reihen', 'Zähl eine Reihe']);
  assert.equal(task?.reading, 'inferred');
  assert.deepEqual(task?.check, { way: 'reverse', result: '12', script: true });
  const plain = cleanTask({ kind: 'number', question: ['3 · 4'], solutions: ['12'], check: { way: 'magic' } })!;
  assert.equal('check' in plain || 'reading' in plain, false);
});

test('a maths variant needs a check that agrees, and a checked base needs one in any subject', () => {
  const base = { ...cleanTask({ kind: 'number', question: ['3 · 4'], solutions: ['12'] })!, id: 't-3', subject: 'ma' };
  const input = { question: ['3 · 5'], solutions: ['15'], hint: ['Zeichne', 'Zähl'], explain: '' };
  const way = 'reverse' as const;
  assert.throws(() => makeVariant(base, input, MA), { message: VARIANT_NEEDS_CHECK });
  assert.throws(() => makeVariant(base, { ...input, check: { way, result: '20' } }, MA), /"20".*"15"/);
  const variant = makeVariant(base, { ...input, check: { way, result: '15.0' } }, MA);
  assert.deepEqual([variant.check, variant.hint], [{ way, result: '15.0' }, ['Zeichne', 'Zähl']]);
  assert.deepEqual(makeVariant(base, input, FR).solutions, ['15']);
  const checked = { ...base, check: { way, result: '12' } };
  assert.throws(() => makeVariant(checked, input, FR), { message: VARIANT_NEEDS_CHECK });
});

test('a variant id leads back to its base task; other ids stay as they are', () => {
  assert.equal(baseTaskId(variantId('t-1', 3)), 't-1');
  assert.equal(baseTaskId('t-1'), 't-1');
  assert.equal(baseTaskId('t~vx'), 't~vx');
  assert.equal(baseTaskId('~v2'), '~v2');
});

test('a task keeps valid language tags of any length and drops the others', () => {
  const tagged = cleanTask({
    ...raw,
    question: [
      { big: '森林', lang: 'zh-hant-tw' },
      { big: 'x', lang: 'Chinesisch' },
    ],
    answerLang: 'fr-fr',
  });
  assert.deepEqual(tagged?.question, [{ big: '森林', lang: 'zh-Hant-TW' }, { big: 'x' }]);
  assert.equal(tagged?.answerLang, 'fr-FR');
  assert.equal(cleanTask({ ...raw, answerLang: 'Französisch' })?.answerLang, undefined);
});

test('a variant keeps the language of its base; a listening task has no variants', () => {
  const base = { ...cleanTask({ ...raw, answerLang: 'fr-FR' })!, id: 't-1', subject: 'fr' } as Task;
  const input = { question: ['Noch einmal'], solutions: ['Salut.'], hint: '', explain: '' };
  assert.equal(makeVariant(base, input, FR).answerLang, 'fr-FR');
  const heard = { ...base, listen: { lang: 'fr-FR', lines: [{ text: 'Bonjour' }] } };
  assert.throws(() => makeVariant(heard, input, FR), { message: NO_LISTENING_VARIANT });
});

test('a task from outside cannot bring a listening text of its own', () => {
  assert.equal('listen' in cleanTask({ ...raw, listen: { lang: 'fr-FR', lines: [{ text: 'x' }] } })!, false);
});
