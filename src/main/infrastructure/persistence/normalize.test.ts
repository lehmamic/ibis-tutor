import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeKidFile } from './normalize.ts';

const task = (over: object) => ({ id: 't-1', subject: 'ma', question: ['?'], solutions: ['1'], ...over });
const figure = {
  template: {
    name: 'T',
    size: [40, 20],
    alt: 'Bild',
    draw: [{ type: 'line', from: [0, 10], to: [40, 10] }],
    answers: [{ type: 'input', id: 'a', at: [20, 5], kind: 'number', answer: 2 }],
  },
  values: {},
};

test('tasks.json drops a task whose figure is broken and keeps the others', () => {
  const tasks = normalizeKidFile(
    'tasks.json',
    [
      task({ id: 't-1' }),
      task({ id: 't-2', kind: 'representation', representation: figure }),
      task({ id: 't-3', kind: 'representation', representation: {} }),
      task({ id: 't-4', kind: 'representation', representation: { ...figure, values: { constructor: 1 } } }),
    ],
    [],
  );
  assert.deepEqual(
    tasks.map((t) => t.id),
    ['t-1', 't-2'],
  );
});

test('a task keeps its hint steps, its reading and its check', () => {
  const task = {
    id: 't-1',
    subject: 'ma',
    question: ['3 · 4'],
    solutions: ['12'],
    hint: ['Zeichne', 'Zähl'],
    reading: 'unsure',
    readingNote: '3 oder 8',
    check: { way: 'reverse', result: '12' },
  };
  assert.deepEqual(normalizeKidFile('tasks.json', [task], []), [task]);
});

test('lessons.json drops a lesson with a broken block, without a job or without a readable main source', () => {
  const source = { materialId: 'm-1' };
  const good = [
    { type: 'text', text: 'gut', source },
    { type: 'question', kind: 'word', question: ['q'], solutions: ['a'], explain: '', check: 1, source },
  ];
  const lesson = (over: object) => ({
    id: 'l-1',
    subject: 'fr',
    topicId: 'tp-a',
    jobId: 'job-1',
    title: 'Familie',
    objective: 'Ziel',
    mainSource: { materialId: 'm-1', label: 'Buch' },
    blocks: good,
    ...over,
  });
  const broken = [
    { type: 'text', text: 'ohne Quelle' },
    { type: 'question', kind: 'word', question: ['q'], solutions: 'a', explain: '', source },
    { type: 'html', html: '<b>' },
    'kaputt',
  ];
  const read = normalizeKidFile(
    'lessons.json',
    [
      lesson({ focus: 7, progress: { solved: [1, 'x'] } }),
      ...broken.map((b, i) => lesson({ id: `l-b${i}`, blocks: [...good, b] })),
      lesson({ id: 'l-2', mainSource: { materialId: 'm-1' } }),
      lesson({ id: 'l-3', jobId: undefined }),
    ],
    [],
  );
  assert.deepEqual(
    read.map((l) => l.id),
    ['l-1'],
  );
  assert.equal(read[0].focus, undefined);
  assert.deepEqual(read[0].progress, { solved: [1] });
  assert.deepEqual(
    read[0].blocks.map((b) => b.type),
    ['text', 'question'],
  );
  assert.ok(!('check' in read[0].blocks[1]));
});
