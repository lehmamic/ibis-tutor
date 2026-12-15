import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { AskSelfRatingCommand } from './AskSelfRating.ts';
import { ProposeMissionCommand } from './ProposeMission.ts';

const answer = { kind: 'topics' as const, levels: { 'tp-a': 'unsure' as const } };

test('an answer to the open topics form is saved and told to Ibis once', async () => {
  const w = ibisWorld();
  await w.tool(AskSelfRatingCommand, { text: '', goalId: 'g-1', topicIds: [] });
  assert.equal(await w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer }), true);
  assert.deepEqual(
    w.host.answered.map((a) => a.answered),
    [{ 'tp-a': 'unsure' }],
  );
  await assert.rejects(w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer }), /No open form/);
  assert.equal(w.host.answered.length, 1);
});

test('an answer without an open form is rejected', async () => {
  const w = ibisWorld();
  await assert.rejects(w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer }), /No open form/);
  assert.equal(w.host.answered.length, 0);
});

const mission = { subjectId: 'fr', text: '', why: 'Ferien in Paris.', success: ['Bestellen.'], notNow: [], frame: [] };

test('«Später» on a mission keeps the date; «Ja» saves it, and a changed mission writes a record', async () => {
  const w = ibisWorld();
  await w.tool(ProposeMissionCommand, mission);
  await w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'mission', choice: 'later' } });
  assert.deepEqual(w.workspace.missions.of(KID), { fr: { postponed: TODAY } });
  assert.match(w.host.answered.at(-1)!.text, /later/);
  await w.tool(ProposeMissionCommand, mission);
  await w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'mission', choice: 'yes' } });
  assert.ok('why' in (w.workspace.missions.of(KID) as Record<string, object>).fr);
  assert.deepEqual(w.workspace.records.of(KID), []);
  await w.tool(ProposeMissionCommand, { ...mission, why: 'Gymiprüfung.' });
  await w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'mission', choice: 'yes' } });
  assert.deepEqual(
    w.workspace.records.of(KID).map((r) => [r.kind, r.text, r.evidence]),
    [['missionChanged', 'Gymiprüfung.', 'Vom Kind bestätigt. Vorher: Ferien in Paris.']],
  );
});
