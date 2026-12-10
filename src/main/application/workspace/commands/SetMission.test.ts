import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { SetMissionCommand } from './SetMission.ts';

const mission = { kidId: KID, subjectId: 'fr', why: 'Ferien in Paris.', success: ['Ich bestelle selbst.'] };

test('the parents write a mission; changing it adds a «missionChanged» record, the first one does not', async () => {
  const w = ibisWorld();
  await assert.rejects(w.as('kid').send(SetMissionCommand, mission), /Eltern/);
  w.actor.parentsOpen = true;
  const first = await w.as('kid').send(SetMissionCommand, mission);
  assert.deepEqual([first.confirmedBy, first.notNow, first.frame], ['parents', [], []]);
  await w.as('kid').send(SetMissionCommand, mission);
  assert.deepEqual(w.workspace.records.of(KID), []);
  await w.as('kid').send(SetMissionCommand, { ...mission, frame: ['Gymiprüfung im März'] });
  const records = w.workspace.records.of(KID);
  assert.deepEqual(
    records.map((r) => [r.number, r.kind, r.by, r.subject]),
    [[1, 'missionChanged', 'app', 'fr']],
  );
  await assert.rejects(w.as('kid').send(SetMissionCommand, { ...mission, why: '' }), /warum/);
});
