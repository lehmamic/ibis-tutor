import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { subject } from '../../../../../test/fakes/subjects.ts';
import { MATH_READ, MATH_SHEET, worksheetMediator, wrongMathSheet } from '../../../../../test/fakes/worksheets.ts';
import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { RecordWorksheetCheckCommand } from '../commands/RecordWorksheetCheck.ts';
import { diagnosisOrder, GetSheetDiagnosisPromptQuery } from './GetSheetDiagnosisPrompt.ts';

const KID = 'kim';

async function checked(over: Partial<WorksheetRecord> = {}, answer: object = MATH_READ) {
  const world = worksheetMediator();
  world.w.subjects.subjects.push(subject('ma', 'Mathe'));
  world.ws.worksheets.files.set(MATH_SHEET, wrongMathSheet(over));
  world.w.actor.actor = 'app';
  await world.mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: MATH_SHEET, answer });
  const ask = () => world.mediator.send(GetSheetDiagnosisPromptQuery, { kidId: KID, sheetId: MATH_SHEET });
  return { ...world, ask };
}

test('the prompt has the wrong tasks with an answer, their solution and how they were worked out', async () => {
  const { ask } = await checked();
  assert.deepEqual(await ask(), {
    order: diagnosisOrder,
    sheetId: MATH_SHEET,
    tasks: [
      { n: 1, question: '42 − 17', solution: '25', read: '35', work: '12 − 7 = 5, 40 − 10 = 30' },
      { n: 4, question: '70 − 25', solution: '45', read: '55' },
    ],
  });
});

test('a wrong word on a maths sheet is no calculation to diagnose', async () => {
  const [first, ...rest] = wrongMathSheet().tasks;
  const word = { ...first, kind: 'word' as const, wordId: 'w-1', question: ['die Summe'], solutions: ['la somme'] };
  const { ask } = await checked({ tasks: [word, ...rest] });
  assert.deepEqual(
    (await ask())?.tasks.map((t) => t.n),
    [4],
  );
});

test('there is nothing to diagnose on an open, a diagnosed, a right, an unsure or a French sheet', async () => {
  const { ws, ask } = await checked();
  const saved = ws.worksheets.files.get(MATH_SHEET)!;
  ws.worksheets.files.set(MATH_SHEET, { ...saved, diagnosed: true });
  assert.equal(await ask(), null);
  ws.worksheets.files.set(MATH_SHEET, wrongMathSheet());
  assert.equal(await ask(), null);
  ws.worksheets.files.delete(MATH_SHEET);
  assert.equal(await ask(), null);

  const right = { items: ['25', '25', '27', '45'].map((read, i) => ({ n: i + 1, read })) };
  assert.equal(await (await checked({}, right)).ask(), null);
  const unsure = { items: [{ n: 1, read: '35', unsure: true }] };
  assert.equal(await (await checked({}, unsure)).ask(), null);
  assert.equal(await (await checked({ subject: 'fr' })).ask(), null);
});

test('the diagnosis gets the ways from school of the subject', async () => {
  const { w, ask } = await checked();
  w.workspace.notes.files.set(KID, [feedbackNote({ subject: 'ma' }), feedbackNote({ id: 'n-2', subject: 'fr' })]);
  assert.deepEqual((await ask())?.schoolWays, [{ way: STEP_WAY }]);
});
