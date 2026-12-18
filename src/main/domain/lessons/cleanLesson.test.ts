import assert from 'node:assert/strict';
import { test } from 'node:test';

import { repeatsHomework } from '../material/homework.ts';
import {
  choicesBalanced,
  cleanBlock,
  cleanLesson,
  type LessonContext,
  MATH_ORDER,
  NO_FRAME,
  NO_MAIN_SOURCE,
  NO_QUESTION,
  TOO_SHORT,
} from './cleanLesson.ts';

const ctx: LessonContext = {
  math: false,
  sources: [{ materialId: 'm1', label: 'Lehrmittel S. 48' }],
  glossary: ['Nenner'],
  lessons: ['l-old'],
};
const math: LessonContext = { ...ctx, math: true };
const source = { materialId: 'm1', page: 'S. 48' };
const template = {
  name: 'Strecke',
  size: [60, 20],
  alt: 'Strecke mit Länge {v}',
  params: { v: { type: 'number', min: 1, max: 50 } },
  draw: [{ type: 'line', from: [0, 10], to: ['v', 10] }],
};
const text = { type: 'text', text: 'Ein Bruch hat Zähler und Nenner.', source };
const example = {
  type: 'example',
  problem: '1/2 + 1/4',
  steps: ['1/2 = 2/4', '2/4 + 1/4 = 3/4'],
  result: '3/4',
  check: { way: 'reverse', result: '3/4' },
  source,
};
const question = {
  type: 'question',
  kind: 'number',
  question: ['Wie viel ist 3 + 4?'],
  solutions: ['7'],
  explain: '3 + 4 = 7',
  check: { way: 'reverse', result: '7' },
  source,
};
const lesson = (blocks: unknown[], extra: object = {}) => ({
  title: 'Brüche addieren',
  objective: 'Ich kann Brüche mit gleichem Nenner addieren.',
  purpose: 'Für die Prüfung am Freitag.',
  afterwards: 'Brüche mit gleichem Nenner zusammenzählen.',
  mainSource: { materialId: 'm1', page: 'S. 48' },
  blocks,
  ...extra,
});

test('a lesson keeps its frame, main source and blocks', () => {
  const draft = cleanLesson(lesson([text, example, question]), math);
  assert.equal(draft.title, 'Brüche addieren');
  assert.deepEqual(draft.mainSource, { materialId: 'm1', page: 'S. 48', label: 'Lehrmittel S. 48' });
  assert.deepEqual(
    draft.blocks.map((b) => b.type),
    ['text', 'example', 'question'],
  );
  assert.equal(draft.dropped, 0);
});

test('unknown blocks, markup and blocks without an approved source are dropped', () => {
  const draft = cleanLesson(
    lesson([
      text,
      { type: 'html', html: '<b>x</b>', source },
      { type: 'text', text: '<script>alert(1)</script>', source },
      { type: 'rule', text: 'Merke: gleicher Nenner.', source: { materialId: 'web-x' } },
      { type: 'rule', text: 'Merke: gleicher Nenner.' },
      { type: 'rule', text: 'Merke: gleicher Nenner.', source },
      question,
    ]),
    ctx,
  );
  assert.deepEqual(
    draft.blocks.map((b) => b.type),
    ['text', 'rule', 'question'],
  );
  assert.equal(draft.dropped, 4);
});

test('a choice question needs its solution among choices of similar length', () => {
  const choice = { ...question, kind: 'choice', choices: ['7', '8', '9'], solutions: ['7'] };
  assert.ok(cleanBlock(choice, ctx));
  assert.equal(cleanBlock({ ...choice, solutions: ['6'] }, ctx), null);
  assert.equal(cleanBlock({ ...choice, choices: ['7', 'eine viel zu lange Antwort'] }, ctx), null);
  assert.equal(cleanBlock({ ...question, solutions: [] }, ctx), null);
  assert.ok(choicesBalanced(['ja', 'nein']));
  assert.ok(!choicesBalanced(['a', 'eine lange Antwort']));
});

test('in maths an example or question without a fitting check is dropped', () => {
  const { check: _q, ...unchecked } = question;
  const { check: _e, ...plain } = example;
  assert.equal(cleanBlock(unchecked, math), null);
  assert.equal(cleanBlock({ ...question, check: { way: 'reverse', result: '8' } }, math), null);
  assert.equal(cleanBlock(plain, math), null);
  assert.ok(cleanBlock(unchecked, ctx));
  assert.ok(cleanBlock(plain, ctx));
});

test('a picture is a template that only shows something', () => {
  const picture = { type: 'picture', template, values: { v: 30 }, caption: 'Eine Strecke', source };
  assert.ok(cleanBlock(picture, ctx));
  assert.equal(cleanBlock({ ...picture, values: { v: 99 } }, ctx), null);
  const answers = [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: 'v' }];
  assert.equal(cleanBlock({ ...picture, template: { ...template, answers } }, ctx), null);
});

test('links only lead to known glossary terms and lessons', () => {
  assert.deepEqual(cleanBlock({ type: 'glossary', term: 'nenner', text: 'Schau nach' }, ctx), {
    type: 'glossary',
    term: 'Nenner',
    text: 'Schau nach',
  });
  assert.equal(cleanBlock({ type: 'glossary', term: 'Zähler', text: '' }, ctx), null);
  assert.ok(cleanBlock({ type: 'lesson', lessonId: 'l-old', text: 'Vorher: Brüche' }, ctx));
  assert.equal(cleanBlock({ type: 'lesson', lessonId: 'l-x', text: 'x' }, ctx), null);
});

test('a lesson without frame, main source, question or enough blocks fails', () => {
  assert.throws(() => cleanLesson(lesson([text, question], { title: '' }), ctx), { message: NO_FRAME });
  assert.throws(() => cleanLesson(lesson([text, question], { mainSource: { materialId: 'x' } }), ctx), {
    message: NO_MAIN_SOURCE,
  });
  assert.throws(() => cleanLesson(lesson([text, text, text]), ctx), { message: NO_QUESTION });
  assert.throws(() => cleanLesson(lesson([text, question]), ctx), { message: TOO_SHORT });
});

test('a maths lesson shows an example first and ends with a question', () => {
  assert.throws(() => cleanLesson(lesson([text, question, example]), math), { message: MATH_ORDER });
  assert.throws(() => cleanLesson(lesson([text, text, question]), math), { message: MATH_ORDER });
  assert.ok(cleanLesson(lesson([text, question, example]), ctx));
});

test('missing blocks are reported, not built', () => {
  const draft = cleanLesson(
    lesson([text, example, question], { missing: [{ block: 'Uhr', why: 'Für die Uhrzeit fehlt ein Bild.' }, {}] }),
    ctx,
  );
  assert.deepEqual(draft.missing, [{ block: 'Uhr', why: 'Für die Uhrzeit fehlt ein Bild.' }]);
});

test('a wholly foreign block keeps its language, a German or unknown one gets none', () => {
  const langOf = (lang: unknown) => (cleanBlock({ ...text, lang }, ctx) as { lang?: string }).lang;
  assert.deepEqual(['fr_FR', 'de-CH', 'Französisch', undefined].map(langOf), [
    'fr-FR',
    undefined,
    undefined,
    undefined,
  ]);
  assert.equal((cleanBlock({ ...example, lang: 'fr-FR' }, ctx) as { lang?: string }).lang, 'fr-FR');
  const word = { ...question, kind: 'word', solutions: ['la mère'], answerLang: 'fr-FR' };
  assert.equal((cleanBlock(word, ctx) as { answerLang?: string }).answerLang, 'fr-FR');
});

test('an example and a question of the homework are dropped, everything else stays', () => {
  const homework: LessonContext = { ...math, isHomework: (q) => JSON.stringify(q).match(/3 \+ 4|1\/2/) !== null };
  assert.equal(cleanBlock(question, homework), null);
  assert.equal(cleanBlock(example, homework), null);
  assert.ok(cleanBlock(text, homework));
  assert.ok(cleanBlock(question, math));
});

test('a text, rule, caption, example step or explanation with the solved homework is dropped', () => {
  const open: LessonContext = { ...math, isHomework: (q) => repeatsHomework(q, ['3.4 + 2.75 =']) };
  const solved = 'Zum Beispiel 3.4 + 2.75 = 6.15.';
  const picture = { type: 'picture', template, values: { v: 12 }, caption: 'Eine Strecke.', source };
  for (const block of [text, { ...text, type: 'rule' }, picture, example, question]) assert.ok(cleanBlock(block, open));
  for (const block of [
    { ...text, text: solved },
    { ...text, type: 'rule', text: solved },
    { ...picture, caption: solved },
    { ...example, steps: [solved] },
    { ...example, problem: '3.4 + 2.75 = 6.15' },
    { ...question, explain: solved },
  ]) {
    assert.ok(cleanBlock(block, math), JSON.stringify(block));
    assert.equal(cleanBlock(block, open), null, JSON.stringify(block));
  }
});
