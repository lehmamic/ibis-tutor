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
