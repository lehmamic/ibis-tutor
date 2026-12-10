import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Practice } from '../../domain/practice/Practice.ts';
import type { AnswerOutcome } from '../../domain/practice/types.ts';
import { practiceAnswerView } from './view.ts';

const practice = () =>
  Practice.withIbis('kim', { mode: 'learn', subjectId: 'fr', topicIds: [], startedAt: '2026-12-07T09:00:00.000Z' });

const outcome = (counted: boolean): AnswerOutcome => ({
  shownId: 't1',
  counted,
  ok: false,
  hint: 'Schau auf die Endung.',
  attempt: 1,
  tries: 2,
  over: false,
  levelChange: 'down',
});

test('the answer view shows the hint only when the answer was not counted', () => {
  assert.equal(practiceAnswerView(practice(), outcome(false)).hint, 'Schau auf die Endung.');
  assert.equal(practiceAnswerView(practice(), outcome(true)).hint, undefined);
});

test('the answer view carries the level change', () => {
  assert.equal(practiceAnswerView(practice(), outcome(true)).levelChange, 'down');
});
