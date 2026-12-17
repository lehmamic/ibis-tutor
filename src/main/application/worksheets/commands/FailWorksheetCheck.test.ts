import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { practiceWorld } from '../../../../../test/fakes/practice.ts';
import { worksheetMediator, worksheetWorld } from '../../../../../test/fakes/worksheets.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { CreateWorksheetCommand, CreateWorksheetCommandHandler } from './CreateWorksheet.ts';
import { FailWorksheetCheckCommand, FailWorksheetCheckCommandHandler } from './FailWorksheetCheck.ts';
import { ReturnWorksheetCommand } from './ReturnWorksheet.ts';

const KID = 'kim';

function setup() {
  const w = practiceWorld();
  const ws = worksheetWorld(w);
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(ws.worksheetDeps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(ws.worksheetDeps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.progress, w.jobs, ws.files, ws.worksheets, w.practices],
      events,
      eventHandlers: w.eventHandlers,
    }),
  );
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, ws, mediator, raised };
}

test('a failed check raises an event and keeps the sheet open', async () => {
  const { w, ws, mediator, raised } = setup();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  w.actor.actor = 'app';
  const error = 'x'.repeat(400);
  assert.equal(await mediator.send(FailWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, error }), true);
  assert.equal(ws.worksheets.files.get(sheet.id)!.status, 'created');
  assert.ok(raised().includes('WorksheetCheckFailed'));
});

test('a failed first read deletes the returned photos', async () => {
  const { mediator, ws } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  const files = ['seite1.jpg', 'seite2.png'].map((name) => ({ name, bytes: new ArrayBuffer(4) }));
  await mediator.send(ReturnWorksheetCommand, { kidId: KID, sheetId: sheet.id, files });
  assert.equal(ws.files.scans.length, 2);
  await mediator.send(FailWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, error: 'unscharf' });
  assert.deepEqual(ws.files.scans, []);
  assert.equal(ws.worksheets.files.get(sheet.id)!.scans, undefined);
});

test('an unknown sheet is ignored without an event', async () => {
  const { w, mediator, raised } = setup();
  w.actor.actor = 'app';
  assert.equal(await mediator.send(FailWorksheetCheckCommand, { kidId: KID, sheetId: 'ws-none', error: 'x' }), true);
  assert.ok(!raised().includes('WorksheetCheckFailed'));
});
