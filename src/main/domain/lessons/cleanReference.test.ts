import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidError } from '../KidError.ts';
import type { LessonContext } from './cleanLesson.ts';
import {
  cleanReference,
  NO_REFERENCE_SOURCE,
  NO_REFERENCE_TITLE,
  NO_RULE,
  REFERENCE_LIMITS,
} from './cleanReference.ts';

const ctx: LessonContext = {
  math: false,
  sources: [{ materialId: 'm1', label: 'Lehrmittel S. 48' }],
  glossary: ['Nenner'],
  lessons: ['l-1'],
};
const math: LessonContext = { ...ctx, math: true };
const source = { materialId: 'm1', page: 'S. 48' };
const rule = { type: 'rule', text: 'Gleiche Nenner: Zähler addieren, Nenner bleibt.', source };
const example = {
  type: 'example',
  problem: '1/4 + 2/4',
  steps: ['1 + 2 = 3'],
  result: '3/4',
  check: { way: 'reverse', result: '3/4' },
  source,
};
const question = {
  type: 'question',
  kind: 'number',
  question: ['3 + 4?'],
  solutions: ['7'],
  explain: '',
  source,
};
const sheet = (blocks: unknown[], extra: object = {}) => ({
  title: 'Brüche addieren',
  mainSource: { materialId: 'm1', page: 'S. 48' },
  blocks,
  ...extra,
});

test('a reference sheet keeps its title, main source and blocks, and drops questions', () => {
  const draft = cleanReference(
    sheet([
      rule,
      example,
      question,
      { type: 'glossary', term: 'nenner', text: '' },
      { type: 'lesson', lessonId: 'l-1', text: 'Mehr dazu' },
    ]),
    math,
  );
  assert.equal(draft.title, 'Brüche addieren');
  assert.equal(draft.mainSource.label, 'Lehrmittel S. 48');
  assert.deepEqual(
    draft.blocks.map((b) => b.type),
    ['rule', 'example', 'glossary', 'lesson'],
  );
  assert.equal(draft.dropped, 1);
});

test('a reference sheet without title, known main source or rule is refused', () => {
  assert.throws(() => cleanReference(sheet([rule], { title: '' }), ctx), new KidError(NO_REFERENCE_TITLE));
  assert.throws(
    () => cleanReference(sheet([rule], { mainSource: { materialId: 'other' } }), ctx),
    new KidError(NO_REFERENCE_SOURCE),
  );
  assert.throws(() => cleanReference(sheet([example]), ctx), new KidError(NO_RULE));
});

test('in maths an example without a fitting check is dropped', () => {
  const unchecked = { ...example, check: { way: 'reverse', result: '4/4' } };
  const draft = cleanReference(sheet([rule, unchecked]), math);
  assert.deepEqual(
    draft.blocks.map((b) => b.type),
    ['rule'],
  );
  assert.equal(cleanReference(sheet([rule, unchecked]), ctx).blocks.length, 2);
});

test('the sheet stays on one page: long texts and blocks over the budget are dropped', () => {
  const long = { type: 'text', text: 'x '.repeat(REFERENCE_LIMITS.text), source };
  const many = Array.from({ length: REFERENCE_LIMITS.maxBlocks + 4 }, (_, i) => ({ ...rule, text: `Regel ${i}` }));
  assert.equal(cleanReference(sheet([rule, long]), ctx).blocks.length, 1);
  assert.equal(cleanReference(sheet(many), ctx).blocks.length, REFERENCE_LIMITS.maxBlocks);
  const big = { ...rule, text: 'y'.repeat(REFERENCE_LIMITS.text - 1) };
  const budgetBlocks = Array.from({ length: REFERENCE_LIMITS.maxBlocks }, () => big);
  const kept = cleanReference(sheet(budgetBlocks), ctx).blocks.length;
  assert.equal(kept, Math.floor(REFERENCE_LIMITS.budget / (REFERENCE_LIMITS.text - 1)));
});
