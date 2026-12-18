import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task } from '../../domain/content/types.ts';
import { figureOf, worksheetView } from './worksheetView.ts';

const task = (over: Partial<Task> = {}): Task => ({
  id: 't-1',
  subject: 'ma',
  topic: 'Zahlen',
  level: 2,
  kind: 'number',
  question: ['Welche Zahl?'],
  solutions: ['40'],
  explain: '',
  hint: '',
  ...over,
});

test('a picture from Claude beats the crop from the photo, and a task without either has no figure', () => {
  const graphic = { type: 'svg' as const, svg: '<svg/>', alt: 'Bild' };
  assert.equal(figureOf(task({ graphic, original: 'job-1-0.png' })).kind, 'graphic');
  assert.deepEqual(figureOf(task({ original: 'job-1-0.png' })), { kind: 'original', file: 'job-1-0.png' });
  assert.equal(figureOf(task()).kind, 'none');
});

test('a practice sheet asks how sure the kid is; a test sheet does not, shows its time goal and other tips', () => {
  const sheet = { title: 'Blatt', code: 'ABC', tasks: [task({ kind: 'choice', choices: ['a', 'b'] })] };
  const practice = worksheetView({ ...sheet, test: false }, { subjectName: 'Mathe', minutes: 20 });
  const exam = worksheetView({ ...sheet, test: true }, { subjectName: 'Mathe', minutes: 20 });
  assert.deepEqual([practice.askSure, practice.minutes, practice.tips.length], [true, undefined, 3]);
  assert.deepEqual([exam.askSure, exam.minutes, exam.tips.length], [false, 20, 2]);
  assert.match(exam.tips[1], /Blatt ABC/);
  assert.deepEqual(practice.items[0].answer, { kind: 'choices', choices: ['a', 'b'] });
});

test('the solution of a task carries the way from school', () => {
  const sheet = { title: 'Blatt', code: 'ABC', test: false, tasks: [task(), task({ id: 't-2' })] };
  const schoolWay = (id: string) => (id === 't-1' ? 'Mit dem Meter.' : undefined);
  const view = worksheetView(sheet, { subjectName: 'Mathe', schoolWay });
  assert.deepEqual(
    view.items.map((i) => i.schoolWay),
    ['Mit dem Meter.', undefined],
  );
});
