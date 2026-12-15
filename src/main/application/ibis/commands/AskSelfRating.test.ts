import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { ALL_ANSWERED, AskSelfRatingCommand } from './AskSelfRating.ts';

test('the self-rating form lists the topics of a goal and saves the rating per topic with the date', async () => {
  const w = ibisWorld();
  await w.tool(AskSelfRatingCommand, { text: '', goalId: 'g-1', topicIds: [] });
  const { form } = w.talk.forms[0];
  assert.equal(form.kind, 'topics');
  if (form.kind !== 'topics') return;
  assert.deepEqual(
    form.topics.map((t) => t.topic),
    ['tp-a'],
  );
  await w
    .as('kid')
    .send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'topics', levels: { 'tp-a': 'unsure' } } });
  assert.deepEqual(w.host.answered[0].answered, { 'tp-a': 'unsure' });
  assert.match(w.host.answered[0].text, /unsicher/);
  assert.deepEqual(w.ratings.of(KID), { 'tp-a': { level: 'unsure', date: TODAY } });
});

test('topics with answers are left out, and without any topic left no form is shown', async () => {
  const w = ibisWorld();
  w.record.content.states = { 'w-a': { box: 1, streak: 1, last: TODAY } };
  assert.equal(await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a'] }), ALL_ANSWERED);
  assert.equal(w.talk.forms.length, 0);
  assert.match(await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a', 'tp-b'] }), /answers already.*: /);
  const { form } = w.talk.forms[0];
  assert.deepEqual(form.kind === 'topics' && form.topics.map((t) => t.topic), ['tp-b']);
});

test('the form needs a goal or topics that exist', async () => {
  const w = ibisWorld();
  await assert.rejects(w.tool(AskSelfRatingCommand, { text: '', topicIds: [] }), /goalId or topicIds/);
  await assert.rejects(w.tool(AskSelfRatingCommand, { text: '', topicIds: ['nope'] }), /Unknown topic/);
  await assert.rejects(
    w.tool(AskSelfRatingCommand, { text: '', goalId: 'nope', topicIds: [] }),
    /Unknown or finished goal/,
  );
});
