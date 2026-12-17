import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkedWithMissing, photoAnswer, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { GetWorksheetCheckPromptQuery } from '../queries/GetWorksheetCheckPrompt.ts';
import { AddWorksheetPhotosCommand } from './AddWorksheetPhotos.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { FailWorksheetCheckCommand } from './FailWorksheetCheck.ts';
import { RecordWorksheetCheckCommand } from './RecordWorksheetCheck.ts';

const KID = 'kim';
const page2 = [{ name: 'seite2.png', bytes: new ArrayBuffer(4) }];

test('an added photo is read only for the missing tasks and joins the same session without counting twice', async () => {
  const world = worksheetMediator();
  const { w, ws, mediator, started } = world;
  const { sheet, count, missing } = await checkedWithMissing(world);
  const session = structuredClone(w.record.sessions[0]);
  assert.equal(await mediator.send(AddWorksheetPhotosCommand, { kidId: KID, sheetId: sheet.id, files: page2 }), true);
  const saved = ws.worksheets.files.get(sheet.id)!;
  assert.deepEqual(saved.adding, [sheet.id + '-scan-2.png']);
  assert.equal(saved.status, 'checked');
  const job = [...w.jobs.files.values()].filter((j) => j.kind === 'worksheet-check').at(-1)!;
  assert.equal(started.at(-1), job.id);
  const prompt = await mediator.send(GetWorksheetCheckPromptQuery, { kidId: KID, jobId: job.id });
  assert.ok(!prompt.checked);
  assert.deepEqual([prompt.scans, prompt.tasks.map((t) => t.n)], [[sheet.id + '-scan-2.png'], missing]);
  const all = photoAnswer(
    sheet,
    sheet.tasks.map(() => true),
  );
  w.actor.actor = 'app';
  const again = await mediator.send(RecordWorksheetCheckCommand, {
    kidId: KID,
    sheetId: sheet.id,
    answer: { ...all, items: all.items.map((i) => (i.n === 1 ? { n: 1, read: sheet.tasks[0].solutions[0] } : i)) },
  });
  assert.deepEqual([again!.right, again!.total], [count.right + missing.length, count.total + missing.length]);
  const after = ws.worksheets.files.get(sheet.id)!;
  assert.equal(after.adding, undefined);
  assert.equal(after.check![0].correct, false, 'a task read before keeps its result');
  assert.deepEqual(after.scans, [sheet.id + '-scan.jpg', sheet.id + '-scan-2.png']);
  const [now] = w.record.sessions;
  assert.deepEqual([now.total, now.correct], [session.total + missing.length, session.correct + missing.length]);
  const step = (await w.goals.read(KID)).step('s-1')!.state;
  assert.deepEqual(step.result, { right: again!.right, total: again!.total, worksheetId: sheet.id });
  assert.deepEqual(await mediator.send(GetWorksheetCheckPromptQuery, { kidId: KID, jobId: job.id }), {
    checked: true,
  });
});

test('a failed read of added photos drops them and keeps the check', async () => {
  const world = worksheetMediator();
  const { ws, mediator } = world;
  const { sheet } = await checkedWithMissing(world);
  const check = structuredClone(ws.worksheets.files.get(sheet.id)!.check);
  await mediator.send(AddWorksheetPhotosCommand, { kidId: KID, sheetId: sheet.id, files: page2 });
  await mediator.send(FailWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, error: 'unscharf' });
  const saved = ws.worksheets.files.get(sheet.id)!;
  assert.deepEqual(
    [saved.status, saved.adding, saved.scans, saved.check],
    ['checked', undefined, [sheet.id + '-scan.jpg'], check],
  );
  assert.deepEqual(ws.files.scans, [sheet.id + '-scan.jpg'], 'the added photo is deleted, the first one stays');
});

test('photos are added only to a checked sheet with missing tasks, one batch at a time', async () => {
  const world = worksheetMediator();
  const { mediator } = world;
  const open = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(
    mediator.send(AddWorksheetPhotosCommand, { kidId: KID, sheetId: open.id, files: page2 }),
    (e) => e instanceof KidError && /erst, wenn das Blatt geprüft ist/.test(e.message),
  );
  const { sheet } = await checkedWithMissing(world);
  await mediator.send(AddWorksheetPhotosCommand, { kidId: KID, sheetId: sheet.id, files: page2 });
  await assert.rejects(
    mediator.send(AddWorksheetPhotosCommand, { kidId: KID, sheetId: sheet.id, files: page2 }),
    /liest die nachgereichten Fotos gerade/,
  );
});
