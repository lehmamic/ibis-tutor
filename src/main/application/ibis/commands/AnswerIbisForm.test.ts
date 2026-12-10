import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { AskTopicsCommand } from './AskTopics.ts';

const answer = { kind: 'topics' as const, goalId: 'g-1', levels: { 'tp-a': 'unsure' as const } };

test('an answer to the open topics form is saved and told to Ibis once', async () => {
  const w = ibisWorld();
  await w.tool(AskTopicsCommand, { text: '', goalId: 'g-1' });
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
