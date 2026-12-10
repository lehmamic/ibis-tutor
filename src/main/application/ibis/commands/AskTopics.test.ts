import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { AskTopicsCommand } from './AskTopics.ts';

test('the topics form lists the topics of the goal and saves how well the kid knows them', async () => {
  const w = ibisWorld();
  await w.tool(AskTopicsCommand, { text: '', goalId: 'g-1' });
  const { form } = w.talk.forms[0];
  assert.equal(form.kind, 'topics');
  if (form.kind !== 'topics') return;
  assert.deepEqual(
    form.topics.map((t) => t.topic),
    ['tp-a'],
  );
  await w.as('kid').send(AnswerIbisFormCommand, {
    kidId: KID,
    answer: { kind: 'topics', goalId: 'g-1', levels: { 'tp-a': 'unsure' } },
  });
  assert.deepEqual(w.host.answered[0].answered, { 'tp-a': 'unsure' });
  assert.match(w.host.answered[0].text, /unsicher/);
});
