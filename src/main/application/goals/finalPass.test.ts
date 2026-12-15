import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { PlanStepProps } from '../../domain/goals/types.ts';
import { finalPassErrors } from './finalPass.ts';

const EXAM = '2026-12-20';
const TODAY = '2026-12-10';

const step = (date: string, kind: PlanStepProps['kind'], status: PlanStepProps['status'] = 'open') => ({
  date,
  kind,
  status,
});
const check = (steps: ReturnType<typeof step>[], free: string[] = [], over = {}) =>
  finalPassErrors({ examDate: EXAM, today: TODAY, steps, usable: (d) => !free.includes(d), ...over });

test('an exam plan without a final pass is refused and names the days', () => {
  const [error] = check([step('2026-12-15', 'practice')]);
  assert.match(error, /final pass \(kind finalPass\)/);
  assert.match(error, /2026-12-18 or 2026-12-19/);
});

test('a final pass one day before is enough', () => {
  assert.deepEqual(check([step('2026-12-19', 'finalPass')]), []);
});

test('a final pass two days before needs a step the day before for its mistakes', () => {
  assert.match(check([step('2026-12-18', 'finalPass')])[0], /review step on 2026-12-19/);
  assert.deepEqual(check([step('2026-12-18', 'finalPass'), step('2026-12-19', 'review')]), []);
  assert.deepEqual(check([step('2026-12-18', 'finalPass'), step('2026-12-19', 'practice')]), []);
});

test('the last final pass three days before is too early', () => {
  assert.match(check([step('2026-12-17', 'finalPass')])[0], /last final pass is on 2026-12-17/);
});

test('a final pass split over days counts its last part', () => {
  const steps = [step('2026-12-16', 'finalPass'), step('2026-12-17', 'finalPass'), step('2026-12-18', 'finalPass')];
  assert.deepEqual(check([...steps, step('2026-12-19', 'review')]), []);
});

test('when both days before are free, any earlier day is allowed', () => {
  assert.deepEqual(check([step('2026-12-17', 'finalPass')], ['2026-12-18', '2026-12-19']), []);
  assert.match(check([], ['2026-12-18', '2026-12-19'])[0], /on a day before the exam/);
});

test('when the day before is free, two days before needs no follow-up', () => {
  assert.deepEqual(check([step('2026-12-18', 'finalPass')], ['2026-12-19']), []);
});

test('an exam tomorrow takes the final pass today', () => {
  assert.deepEqual(check([step('2026-12-19', 'finalPass')], [], { today: '2026-12-19' }), []);
  assert.match(check([], [], { today: '2026-12-19' })[0], /on 2026-12-19,/);
});

test('a final pass already done counts, a skipped one does not', () => {
  assert.deepEqual(check([step('2026-12-19', 'finalPass', 'done')]), []);
  assert.match(check([step('2026-12-19', 'finalPass', 'skipped')])[0], /needs a final pass/);
});

test('an exam today or past needs no final pass', () => {
  assert.deepEqual(check([], [], { today: EXAM }), []);
});
