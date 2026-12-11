import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanTemplate } from '../representations/template.ts';
import { WRITE_SOMETHING } from './checkAnswer.ts';
import { answerText, checkTaskAnswer, FILL_ALL, unansweredHint } from './checkTaskAnswer.ts';

const representation = {
  template: cleanTemplate({
    name: 'T',
    size: [60, 20],
    alt: 'Bild',
    params: {},
    draw: [{ type: 'line', from: [0, 10], to: [60, 10] }],
    answers: [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: '2 * 3' }],
  }),
  values: {},
};
const figureTask = { kind: 'representation' as const, solutions: ['A = 6'], representation };

test('a figure task is checked from the rules of its template', () => {
  assert.equal(checkTaskAnswer(figureTask, '{"a":"6"}').ok, true);
  assert.equal(checkTaskAnswer(figureTask, '{"a":"7"}').ok, false);
});

test('other tasks are checked as before', () => {
  assert.equal(checkTaskAnswer({ kind: 'number', solutions: ['6'] }, '6').ok, true);
});

test('an incomplete answer does not count and says what is missing', () => {
  assert.equal(unansweredHint(figureTask, '{}'), FILL_ALL + 'A.');
  assert.equal(unansweredHint(figureTask, '{"a":"6"}'), null);
  assert.equal(unansweredHint({ kind: 'word', solutions: ['x'] }, ' '), WRITE_SOMETHING);
  assert.equal(unansweredHint({ kind: 'choice', solutions: ['x'] }, ''), null);
});

test('a stored figure that no longer resolves is checked as plain text instead of crashing', () => {
  const broken = { ...figureTask, representation: { template: {}, values: {} } as never };
  assert.equal(checkTaskAnswer(broken, 'A = 6').ok, true);
  assert.equal(unansweredHint(broken, ''), WRITE_SOMETHING);
});

test('a figure answer reads as labels and values, not as JSON', () => {
  assert.equal(answerText(figureTask, '{"a":"7"}'), 'A = 7');
  assert.equal(answerText({ kind: 'word', solutions: ['x'] }, 'y'), 'y');
});
