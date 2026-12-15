import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalProgress, isLate, nextExam, stepActions } from './stepRules.ts';

test('only an open step before today is late', () => {
  assert.equal(isLate({ status: 'open', date: '2026-12-09' }, '2026-12-10'), true);
  assert.equal(isLate({ status: 'done', date: '2026-12-09' }, '2026-12-10'), false);
  assert.equal(isLate({ status: 'open', date: '2026-12-10' }, '2026-12-10'), false);
});

test('a step offers the ways that fit its kind and medium', () => {
  assert.deepEqual(stepActions({ kind: 'practice', status: 'open' }), {
    open: true,
    onPaper: false,
    canPrint: true,
    withIbisOrAlone: true,
    onlyWithIbis: false,
    ways: ['screen', 'sheet'],
  });
  assert.deepEqual(stepActions({ kind: 'practice', status: 'open', medium: 'paper' }).ways, ['sheet']);
  assert.deepEqual(stepActions({ kind: 'flashcards', status: 'open', medium: 'paper' }).ways, ['flashcards']);
  assert.deepEqual(stepActions({ kind: 'worksheet', status: 'open' }).withIbisOrAlone, false);
  assert.deepEqual(stepActions({ kind: 'practiceTest', status: 'open' }).ways, ['sheet', 'screen']);
  assert.deepEqual(stepActions({ kind: 'practiceTest', status: 'open', medium: 'screen' }).ways, ['screen']);
  assert.deepEqual(stepActions({ kind: 'homework', status: 'open' }).ways, []);
  assert.deepEqual(stepActions({ kind: 'review', status: 'done' }).canPrint, false);
});

test('a final pass runs only on screen with Ibis, never alone or on paper', () => {
  const actions = { open: true, onPaper: false, canPrint: false, withIbisOrAlone: false, onlyWithIbis: true };
  assert.deepEqual(stepActions({ kind: 'finalPass', status: 'open' }), { ...actions, ways: ['screen'] });
  assert.deepEqual(stepActions({ kind: 'finalPass', status: 'open', medium: 'paper' }), {
    ...actions,
    ways: ['screen'],
  });
});

test('the progress of a goal counts its done steps and leaves skipped ones out', () => {
  const steps = [
    { goalId: 'g', status: 'done' as const },
    { goalId: 'g', status: 'open' as const },
    { goalId: 'g', status: 'skipped' as const },
    { goalId: 'h', status: 'done' as const },
  ];
  assert.deepEqual(goalProgress(steps, 'g'), { done: 1, total: 2 });
});

test('the next exam is the earliest active goal from today on that fits', () => {
  const goal = (id: string, targetDate: string, status = 'active') => ({
    id,
    title: id,
    kind: 'exam' as const,
    status: status as 'active',
    targetDate,
  });
  const goals = [
    goal('past', '2026-12-01'),
    goal('late', '2026-12-20'),
    goal('soon', '2026-12-12'),
    goal('done', '2026-12-11', 'done'),
  ];
  assert.deepEqual(nextExam(goals, '2026-12-10'), { goalId: 'soon', title: 'soon', date: '2026-12-12' });
  assert.equal(nextExam(goals, '2026-12-10', (g) => g.id === 'late')?.goalId, 'late');
  assert.equal(nextExam([], '2026-12-10'), undefined);
});
