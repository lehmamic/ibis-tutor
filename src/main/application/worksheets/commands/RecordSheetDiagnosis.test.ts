import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject } from '../../../../../test/fakes/subjects.ts';
import { MATH_READ, MATH_SHEET, worksheetMediator, wrongMathSheet } from '../../../../../test/fakes/worksheets.ts';
import { RecordSheetDiagnosisCommand } from './RecordSheetDiagnosis.ts';
import { RecordWorksheetCheckCommand } from './RecordWorksheetCheck.ts';

const KID = 'kim';
const diagnosis = { label: 'regrouping', step: '40 − 10 statt 30 − 10', correction: '30 − 10 = 20' };

async function checkedSheet() {
  const world = worksheetMediator();
  world.w.subjects.subjects.push(subject('ma', 'Mathe'));
  world.ws.worksheets.files.set(MATH_SHEET, wrongMathSheet());
  world.w.actor.actor = 'app';
  await world.mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: MATH_SHEET, answer: MATH_READ });
  const record = (answer: unknown) =>
    world.mediator.send(RecordSheetDiagnosisCommand, { kidId: KID, sheetId: MATH_SHEET, answer });
  return { ...world, record };
}

test('sheet and session get the diagnosis together, at the task with that number', async () => {
  const { w, ws, raised, record } = await checkedSheet();
  assert.equal(await record({ items: [{ n: 4, ...diagnosis }] }), 1);
  const saved = ws.worksheets.files.get(MATH_SHEET)!;
  assert.deepEqual(saved.check![3].diagnosis, diagnosis);
  assert.equal(saved.diagnosed, true);
  const [session] = w.record.sessions;
  assert.deepEqual(
    session.tasks.map((t) => [t.n, t.tag, t.diagnosis?.label]),
    [
      [1, session.tasks[0].tag, undefined],
      [2, undefined, undefined],
      [3, 'leer', undefined],
      [4, 'Übertrag', 'regrouping'],
    ],
  );
  assert.ok(raised().includes('WorksheetDiagnosed'));
});

test('the diagnosis does not count the answers a second time', async () => {
  const { w, record } = await checkedSheet();
  const before = structuredClone((await w.learning.read(KID)).states);
  assert.ok(Object.keys(before).length);
  await record({ items: [{ n: 4, ...diagnosis }] });
  assert.deepEqual((await w.learning.read(KID)).states, before);
  assert.equal(w.record.sessions.length, 1);
});

test('a second answer, or one for a sheet that is gone, changes nothing', async () => {
  const { ws, record } = await checkedSheet();
  await record({});
  assert.equal(ws.worksheets.files.get(MATH_SHEET)!.diagnosed, true);
  assert.equal(await record({ items: [{ n: 4, ...diagnosis }] }), 0);
  ws.worksheets.files.delete(MATH_SHEET);
  assert.equal(await record({ items: [{ n: 4, ...diagnosis }] }), 0);
});
