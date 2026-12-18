import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { subject } from '../../../../../test/fakes/subjects.ts';
import {
  checkedWithMissing,
  MATH_READ,
  MATH_SHEET,
  worksheetMediator,
  wrongMathSheet,
} from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from '../commands/CreateWorksheet.ts';
import { RecordSheetDiagnosisCommand } from '../commands/RecordSheetDiagnosis.ts';
import { RecordWorksheetCheckCommand } from '../commands/RecordWorksheetCheck.ts';
import { GetWorksheetResultQuery } from './GetWorksheetResult.ts';

const KID = 'kim';

test('the result shows each task with what was read, and hides the solution of a task still open', async () => {
  const world = worksheetMediator();
  const { mediator } = world;
  const { sheet, count, missing } = await checkedWithMissing(world);
  const result = await mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id });
  assert.deepEqual([result.right, result.total, result.missing], [count.right, count.total, missing]);
  assert.deepEqual(result.items[0], {
    n: 1,
    question: 'Wort 1',
    read: 'falsch',
    state: 'wrong',
    solution: sheet.tasks[0].solutions[0],
    mistake: { text: 'Wort' },
    figure: false,
  });
  assert.equal(result.items[1].state, 'right');
  const open = result.items.find((i) => i.n === missing[0])!;
  assert.deepEqual([open.state, open.solution], ['missing', undefined]);
  assert.deepEqual(result.practise, ['Familie']);
  assert.deepEqual(result.sure, []);
  assert.deepEqual(result.photos, [{ page: 1, picture: 'data:image/png;base64,AAAA' }]);
  assert.equal(result.canAddPhotos, true);
});

test('a sheet that is not checked has no result', async () => {
  const { mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id }), /noch nicht geprüft/);
});

async function checkedMaths() {
  const world = worksheetMediator();
  const { w, ws, mediator } = world;
  w.subjects.subjects.push(subject('ma', 'Mathe'));
  ws.worksheets.files.set(MATH_SHEET, wrongMathSheet());
  w.actor.actor = 'app';
  await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: MATH_SHEET, answer: MATH_READ });
  const result = () => mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: MATH_SHEET });
  const diagnose = (items: object[]) =>
    mediator.send(RecordSheetDiagnosisCommand, { kidId: KID, sheetId: MATH_SHEET, answer: { items } });
  const running = (status: string) =>
    w.jobs.files.set('job-c', { id: 'job-c', kind: 'worksheet-check', worksheetId: MATH_SHEET, status } as never);
  return { ...world, result, diagnose, running };
}

test('a wrong task shows the words for the kid, the wrong step and the correction; an empty one «Nicht gelöst»', async () => {
  const { result, diagnose } = await checkedMaths();
  await diagnose([
    { n: 1, label: 'regrouping', step: '40 − 10', correction: '30 − 10 = 20', kidText: 'Zehner vergessen' },
    { n: 4, label: 'regrouping', step: '70 − 20 = 50' },
  ]);
  const { items, insight } = await result();
  assert.deepEqual(items[0].mistake, { text: 'Zehner vergessen', step: '40 − 10', correction: '30 − 10 = 20' });
  assert.equal(items[1].mistake, undefined);
  assert.deepEqual(items[2].mistake, { text: 'Nicht gelöst' });
  assert.deepEqual(items[3].mistake, { text: 'Übertrag vergessen oder verwechselt', step: '70 − 20 = 50' });
  assert.equal(insight, 'ready');
});

test('the result waits only while the check job of this sheet still runs', async () => {
  const { result, diagnose, running } = await checkedMaths();
  running('running');
  assert.equal((await result()).insight, 'pending');
  running('failed');
  assert.equal((await result()).insight, 'none');
  running('running');
  await diagnose([]);
  assert.equal((await result()).insight, 'none');
});

test('the result says what comes next: the mistakes and the next open step that fits the sheet', async () => {
  const world = worksheetMediator();
  const { sheet } = await checkedWithMissing(world);
  const { plan } = world.w.goals.of(KID);
  const step = { ...plan[0], kind: 'flashcards' as const, status: 'open' as const };
  plan.push(
    { ...step, id: 's-3', title: 'Später', date: '2026-12-20' },
    { ...step, id: 's-2', title: 'Wörter üben', date: '2026-12-11' },
  );
  const { next } = await world.mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id });
  assert.deepEqual(next, { mistakes: 1, step: { title: 'Wörter üben', date: '2026-12-11' } });
});

test('the feedback on this sheet shows with the choices, and the way from school at its task', async () => {
  const world = worksheetMediator();
  const { sheet, missing } = await checkedWithMissing(world);
  const at = (n: number, id: string) =>
    feedbackNote({ id, topicId: 'tp-a' }, { sheetId: sheet.id, n, taskId: sheet.tasks[n - 1].id });
  world.w.workspace.notes.files.set(KID, [
    at(1, 'n-1'),
    at(missing[0], 'n-2'),
    feedbackNote({ id: 'n-3' }, { sheetId: 'ws-other' }),
  ]);
  const result = await world.mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id });
  assert.deepEqual(
    result.feedback.map((f) => [f.id, f.n]),
    [
      ['n-1', 1],
      ['n-2', missing[0]],
    ],
  );
  assert.equal(result.items[0].schoolWay, STEP_WAY);
  assert.equal(result.items[missing[0] - 1].schoolWay, undefined, 'an open task gives nothing away');
  assert.equal(result.feedbackChoices.length, 5);
});
