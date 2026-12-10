import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { practiceWorld } from '../../../../../test/fakes/practice.ts';
import { worksheetWorld } from '../../../../../test/fakes/worksheets.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { OpenWorksheetCommand, OpenWorksheetCommandHandler } from './OpenWorksheet.ts';

const KID = 'kim';

function setup() {
  const w = practiceWorld();
  const ws = worksheetWorld(w);
  const mediator = createMediator(
    [register(OpenWorksheetCommand, new OpenWorksheetCommandHandler(ws.worksheetDeps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
      eventHandlers: [],
    }),
  );
  return { ws, mediator };
}

test('the pdf of a worksheet is opened', async () => {
  const { ws, mediator } = setup();
  assert.equal(await mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: 'ws-1' }), true);
  assert.deepEqual(ws.opened, ['ws-1.pdf']);
});

test('a bad worksheet id is rejected and nothing is opened', async () => {
  const { ws, mediator } = setup();
  await assert.rejects(
    mediator.send(OpenWorksheetCommand, { kidId: KID, sheetId: '../x' }),
    /worksheet id looks like ws-/,
  );
  assert.deepEqual(ws.opened, []);
});
