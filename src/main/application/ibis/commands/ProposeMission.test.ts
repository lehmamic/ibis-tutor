import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ProposeMissionCommand } from './ProposeMission.ts';

const args = {
  subjectId: 'fr',
  text: '',
  why: 'Ferien in Paris.',
  success: ['Ich bestelle selbst.'],
  notNow: [],
  frame: [],
};

test('propose_mission shows the mission as a form and saves nothing', async () => {
  const w = ibisWorld();
  assert.match(await w.tool(ProposeMissionCommand, args), /form is shown/);
  const form = w.talk.forms.at(-1)?.form;
  assert.deepEqual(form, {
    kind: 'mission',
    subjectId: 'fr',
    subject: 'Französisch',
    mission: { why: 'Ferien in Paris.', success: ['Ich bestelle selbst.'], notNow: [], frame: [] },
  });
  assert.deepEqual(w.workspace.missions.of(KID), {});
  await assert.rejects(w.tool(ProposeMissionCommand, { ...args, why: '' }), /needs a why/);
  await assert.rejects(w.tool(ProposeMissionCommand, { ...args, subjectId: 'xx' }), /Unknown subject/);
});
