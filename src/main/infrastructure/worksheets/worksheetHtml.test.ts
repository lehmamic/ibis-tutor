import assert from 'node:assert/strict';
import { test } from 'node:test';

import { STEP_QUESTION, STEP_WAY } from '../../../../test/fakes/sheetFeedback.ts';
import { sheetTask } from '../../../../test/fakes/worksheets.ts';
import { worksheetView } from '../../application/worksheets/worksheetView.ts';
import { solutionsHtml } from './worksheetHtml.ts';

test('the solution sheet shows the way from school next to the explanation, as text', () => {
  const step = sheetTask(1, { question: [STEP_QUESTION], solutions: ['0.12'], explain: '0.72 : 6 = 0.12' });
  const sheet = { title: 'Dezimalzahlen', code: 'M2B', test: false, tasks: [step, sheetTask(2)] };
  const html = (way: string) =>
    solutionsHtml(
      worksheetView(sheet, { subjectName: 'Mathe', schoolWay: (id) => (id === step.id ? way : undefined) }),
    );
  assert.ok(html(STEP_WAY).includes(STEP_WAY));
  assert.equal(html(STEP_WAY).split('So macht ihr es in der Schule').length, 2);
  assert.ok(!html('<script>').includes('<script>'));
});
