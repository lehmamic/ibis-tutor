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

test('a «missionChanged» record keeps the whole new why and names the other parts that changed', async () => {
  const w = ibisWorld();
  w.actor.parentsOpen = true;
  const longWhy = (word: string) => `${word} `.repeat(80).trim().slice(0, 400);
  await w.as('kid').send(SetMissionCommand, { ...mission, why: longWhy('alt') });
  await w.as('kid').send(SetMissionCommand, { ...mission, why: longWhy('neu'), frame: ['Gymiprüfung im März'] });
  await w.as('kid').send(SetMissionCommand, { ...mission, why: longWhy('neu'), success: ['Ich lese ein Buch.'] });
  const [whyRecord, successRecord] = w.workspace.records.of(KID);
  assert.equal(whyRecord.text, longWhy('neu'));
  assert.match(whyRecord.evidence ?? '', /^Von den Eltern geändert\. Rahmen geändert\. Vorher: alt alt/);
  assert.ok((whyRecord.evidence ?? '').length <= 300);
  assert.equal(successRecord.text, 'Erfolg geändert. Rahmen geändert.');
  assert.equal(successRecord.evidence, 'Von den Eltern geändert.');
});
