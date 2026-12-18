import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanResult as clean } from './cleanResult.ts';

test('each page of one material may bring its words and tasks', async () => {
  const words = Array.from({ length: 450 }, (_, i) => ({ question: 'w' + i, answer: 'a' + i }));
  assert.equal(clean({ words }).words.length, 200);
  assert.equal(clean({ words }, 3).words.length, 450);
});

test('words and tasks keep the file they came from only when it is one of the files, and each file its problem', () => {
  const task = { kind: 'word', question: ['la mère'], solutions: ['die Mutter'], level: 1, topic: 'Familie' };
  const result = clean(
    {
      words: [
        { question: 'la mère', answer: 'die Mutter', file: 'a.jpg' },
        { question: 'le père', answer: 'der Vater', file: '../x.jpg' },
      ],
      tasks: [{ ...task, file: 'b.jpg' }, task],
      files: [{ file: 'a.jpg' }, { file: 'b.jpg', problem: 'unscharf ' + 'x'.repeat(300) }, { file: 'a.jpg' }, 'x'],
    },
    2,
    ['a.jpg', 'b.jpg'],
  );
  assert.deepEqual(
    result.words.map((w) => w.file),
    ['a.jpg', undefined],
  );
  assert.deepEqual(
    result.tasks.map((t) => t.file),
    ['b.jpg', undefined],
  );
  assert.equal(result.files?.length, 2);
  assert.equal(result.files?.[1].problem?.length, 160);
  assert.equal(clean({ files: [{ file: 'a.jpg' }] }).files, undefined);
});

const sum = { kind: 'number', question: ['0.4 + 0.1'], solutions: ['0.5'], level: 1, topic: 'Dezimalzahlen' };
const check = { way: 'reverse', result: '0.5' };
const MATH = { id: 'ma', name: 'Mathe' };

test('in maths a task without a check that agrees is refused and counted, other subjects stay as they were', () => {
  const tasks = [sum, { ...sum, check }, { ...sum, check: { ...check, result: '0.41' } }];
  const maths = clean({ tasks }, 1, [], MATH);
  assert.deepEqual([maths.tasks.length, maths.refused], [1, 2]);
  const french = clean({ tasks }, 1, [], { id: 'fr', name: 'Französisch' });
  assert.deepEqual([french.tasks.length, french.refused], [3, undefined]);
  assert.equal(clean({ tasks }, 1, [], { id: '', name: 'Mathematik' }).refused, 2);
});

test('a maths task from a file is unsure until Claude says how it was read; typed text has no reading', () => {
  const tasks = [
    { ...sum, check, file: 'a.jpg' },
    { ...sum, check, file: 'a.jpg', reading: 'clear' },
  ];
  assert.deepEqual(
    clean({ tasks }, 1, ['a.jpg'], MATH).tasks.map((t) => t.reading),
    ['unsure', 'clear'],
  );
  assert.deepEqual(
    clean({ tasks }, 1, [], MATH).tasks.map((t) => 'reading' in t),
    [false, false],
  );
  assert.equal(clean({ tasks }, 1, ['a.jpg'], { id: 'fr' }).tasks[0].reading, undefined);
});

const mistake = {
  question: '52 − 17',
  given: '45',
  label: 'regrouping',
  step: '2 − 7 umgedreht',
  correction: '12 − 7',
};

test('mistakes on a filled-in maths sheet keep their first wrong step, the stumbling blocks are only Claude’s own', () => {
  const broken = [{ ...mistake, label: 'magic' }, { ...mistake, step: '' }, { ...mistake, question: '' }, 'x', null];
  const other = { ...mistake, label: 'other', file: 'b.jpg' };
  const raw = {
    kind: 'worksheet',
    mistakes: [mistake, { ...mistake, file: 'a.jpg' }, other, ...broken],
    stumblingBlocks: ['Minus', 'Übertrag', ...Array.from({ length: 12 }, (_, i) => 'b' + i)],
  };
  const result = clean(raw, 1, ['a.jpg'], MATH);
  assert.equal(result.mistakes?.length, 3);
  assert.deepEqual(result.mistakes?.[0], mistake);
  assert.deepEqual(
    result.mistakes?.map((m) => m.file),
    [undefined, 'a.jpg', undefined],
  );
  assert.deepEqual(result.stumblingBlocks.slice(0, 3), ['Minus', 'Übertrag', 'b0']);
  assert.equal(result.stumblingBlocks.length, 10);
  assert.equal(clean({ ...raw, mistakes: Array(50).fill(mistake) }, 1, [], MATH).mistakes?.length, 30);
});

test('only a filled-in sheet that may hold maths has mistakes', () => {
  assert.equal(clean({ kind: 'textbook', mistakes: [mistake] }, 1, [], MATH).mistakes, undefined);
  const french = clean({ kind: 'worksheet', mistakes: [mistake] }, 1, [], { id: 'fr', name: 'Französisch' });
  assert.deepEqual([french.mistakes, french.stumblingBlocks], [undefined, []]);
  for (const subject of [{ id: 'gy' }, { id: 'x1', name: 'Gymi-Vorbereitung' }, { id: '', name: undefined }])
    assert.deepEqual(clean({ kind: 'worksheet', mistakes: [mistake] }, 1, [], subject).mistakes, [mistake]);
});

test('languages: valid tags stay on both sides, and only a language the material uses brings its profile', () => {
  const result = clean({
    words: [
      { question: 'der Wald', answer: 'το δάσος', questionLang: 'de-ch', answerLang: 'el-gr' },
      { question: 'der See', answer: 'η λίμνη', questionLang: 'deutsch', answerLang: 7 },
    ],
    languages: [
      { tag: 'el-GR', letters: ['ά'] },
      { tag: 'ru-RU', letters: ['ё'] },
    ],
  });
  assert.deepEqual(
    result.words.map((w) => [w.questionLang, w.answerLang]),
    [
      ['de-CH', 'el-GR'],
      [undefined, undefined],
    ],
  );
  assert.deepEqual(result.languages, [{ tag: 'el-GR', name: 'Griechisch', script: 'Grek', letters: ['ά'] }]);
  assert.equal(clean({ words: [{ question: 'a', answer: 'b' }] }).languages, undefined);
});

test('listening texts come in as tasks next to the others', () => {
  const question = { kind: 'word', question: ['Wer spricht?'], solutions: ['Lou'] };
  const result = clean({
    tasks: [{ kind: 'word', question: ['q'], solutions: ['a'] }],
    listening: [{ title: 'Au bois', lang: 'fr-FR', lines: [{ text: 'Bonjour' }], questions: [question] }],
  });
  assert.deepEqual(
    result.tasks.map((t) => t.listen?.title),
    [undefined, 'Au bois'],
  );
  assert.deepEqual(
    result.languages?.map((l) => l.tag),
    ['fr-FR'],
  );
});
