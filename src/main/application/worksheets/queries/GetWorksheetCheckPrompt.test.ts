import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoAnswer, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from '../commands/CreateWorksheet.ts';
import { RecordWorksheetCheckCommand } from '../commands/RecordWorksheetCheck.ts';
import { ReturnWorksheetCommand } from '../commands/ReturnWorksheet.ts';
import { GetWorksheetCheckPromptQuery, NO_SCAN, SHEET_GONE } from './GetWorksheetCheckPrompt.ts';

const KID = 'kim';

async function returnedSheet() {
  const world = worksheetMediator();
  const sheet = await world.mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await world.mediator.send(ReturnWorksheetCommand, {
    kidId: KID,
    sheetId: sheet.id,
    files: [{ name: 'Foto.jpg', bytes: new ArrayBuffer(4) }],
  });
  const [job] = [...world.w.jobs.files.values()].filter((j) => j.kind === 'worksheet-check');
  const ask = () => world.mediator.send(GetWorksheetCheckPromptQuery, { kidId: KID, jobId: job.id });
  return { ...world, sheet, job, ask };
}

test("the check prompt gives the job's sheet with its code, photo and numbered plain tasks, no solutions", async () => {
  const { sheet, ask } = await returnedSheet();
  const prompt = await ask();
  assert.equal(prompt.checked, false);
  if (prompt.checked) return;
  assert.deepEqual([prompt.sheetId, prompt.code, prompt.scans], [sheet.id, sheet.code, [sheet.id + '-scan.jpg']]);
  assert.deepEqual(prompt.tasks[0], { n: 1, question: String(sheet.tasks[0].question[0]), kind: 'word' });
  assert.ok(sheet.tasks.every((task) => !JSON.stringify(prompt).includes(task.solutions[0])));
});

test('a sheet checked before a crash says so, and a sheet that is gone or has no photo fails for the kid', async () => {
  const { w, ws, mediator, sheet, job, ask } = await returnedSheet();
  w.actor.actor = 'app';
  await mediator.send(RecordWorksheetCheckCommand, {
    kidId: KID,
    sheetId: sheet.id,
    answer: photoAnswer(
      sheet,
      sheet.tasks.map(() => true),
    ),
  });
  assert.deepEqual(await ask(), { checked: true });
  ws.worksheets.files.set(sheet.id, { ...sheet, status: 'returned', scans: undefined });
  await assert.rejects(ask(), { message: NO_SCAN });
  ws.worksheets.files.delete(sheet.id);
  await assert.rejects(ask(), { message: SHEET_GONE });
  w.jobs.files.set(job.id, { ...job, worksheetId: undefined });
  await assert.rejects(ask(), { message: SHEET_GONE });
});
