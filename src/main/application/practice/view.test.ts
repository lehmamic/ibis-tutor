import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../test/fakes/representations.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import type { AnswerOutcome } from '../../domain/practice/types.ts';
import { practiceAnswerView, practiceView } from './view.ts';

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
});

test('the answer view shows the hint only when the answer was not counted', () => {
  assert.equal(practiceAnswerView(practice(), outcome(false)).hint, 'Schau auf die Endung.');
  assert.equal(practiceAnswerView(practice(), outcome(true)).hint, undefined);
});

test('the view lists the steps of a hint, one for a plain text and none without a hint', () => {
  const hintsOf = (hint: string | string[]) => {
    const p = practice();
    p.put({
      id: 't',
      subject: 'ma',
      topic: 'Malnehmen',
      level: 1,
      kind: 'number',
      question: ['3 · 4'],
      solutions: ['12'],
      explain: '',
      hint,
    });
    return practiceView(p).task?.hints;
  };
  assert.deepEqual(hintsOf(['Zeichne', 'Zähl']), ['Zeichne', 'Zähl']);
  assert.deepEqual(hintsOf('Zähl'), ['Zähl']);
  assert.equal(hintsOf(''), undefined);
});

test('the photo crop shows only when no template draws the task, so a filled-in sheet never shows the answer', () => {
  const originalOf = (over: Record<string, unknown>) => {
    const p = practice();
    p.put({
      id: 't',
      subject: 'ma',
      topic: 'Zahlenstrahl',
      level: 1,
      kind: 'number',
      question: ['Welche Zahl?'],
      solutions: ['40'],
      explain: '',
      hint: '',
      original: 'job-1-0.png',
      ...over,
    });
    return practiceView(p).task?.original;
  };
  assert.equal(originalOf({ representation: { template: NUMBER_LINE, values: { to: 40 } } }), undefined);
  assert.equal(originalOf({ graphic: { type: 'svg', svg: '<svg/>', alt: 'nachgezeichnet' } }), true);
  assert.equal(originalOf({}), true);
});
