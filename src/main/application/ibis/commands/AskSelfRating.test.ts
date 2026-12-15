import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { ALL_ANSWERED, AskSelfRatingCommand } from './AskSelfRating.ts';

const YESTERDAY = addDays(TODAY, -1);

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

test('a topic with answers comes back when its self-rating differs from the answers of the last week', async () => {
  const w = ibisWorld();
  w.record.content.states = { 'w-a': { box: 2, streak: 0, last: TODAY }, 'w-b': { box: 2, streak: 0, last: TODAY } };
  const answer = (wordId: string, correct: boolean) => ({ topic: 'Familie', level: 1, correct, attempts: 1, wordId });
  const tasks = [
    ...[1, 2, 3, 4, 5].map(() => answer('w-a', false)),
    ...[1, 2, 3, 4, 5].map(() => answer('w-b', false)),
  ];
  w.record.sessions.push({
    subject: 'fr',
    mode: 'tutor',
    date: TODAY,
    total: 10,
    correct: 0,
    stars: 0,
    tasks,
  } as never);
  w.ratings.files.set(KID, { 'tp-a': { level: 'known', date: YESTERDAY }, 'tp-b': { level: 'new', date: YESTERDAY } });
  const text = await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a', 'tp-b'] });
  const { form } = w.talk.forms[0];
  assert.deepEqual(form.kind === 'topics' && form.topics.map((t) => [t.topic, t.level]), [['tp-a', 'known']]);
  assert.match(text, /Asked again because .*differ.*: tp-a\./);
  assert.match(text, /Left out because .*: tp-b\./);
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

test('for a goal with a limit the self-rating is compared with the answers inside the limit only', async () => {
  const w = ibisWorld();
  const goals = await w.goals.read(KID);
  const goal = goals.goal('g-1')!;
  w.goals.seed(KID, {
    goals: [{ ...goal.state, scope: { topicIds: ['tp-a'], limit: { text: 'nur Wörter', kinds: ['words'] } } }],
    plan: [],
  });
  w.record.content.states = { 'w-a': { box: 2, streak: 3, last: TODAY }, a1: { box: 1, streak: 0, last: TODAY } };
  const answer = (id: string, correct: boolean) => ({
    topic: 'Familie',
    level: 1,
    correct,
    attempts: 1,
    ...(id.startsWith('w-') ? { wordId: id } : { taskId: id }),
  });
  const tasks = [...[1, 2, 3, 4, 5].map(() => answer('w-a', true)), ...[1, 2, 3, 4, 5].map(() => answer('a1', false))];
  w.record.sessions.push({
    subject: 'fr',
    mode: 'tutor',
    date: TODAY,
    total: 10,
    correct: 5,
    stars: 0,
    tasks,
  } as never);
  w.ratings.files.set(KID, { 'tp-a': { level: 'known', date: YESTERDAY } });
  assert.equal(await w.tool(AskSelfRatingCommand, { text: '', goalId: 'g-1', topicIds: [] }), ALL_ANSWERED);
  assert.equal(w.talk.forms.length, 0);
  await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a'] });
  assert.equal(w.talk.forms.length, 1, 'without the goal all answers count, and they differ from «kann ich»');
});

test('a topic the kid re-rated is not asked again because of answers from before the new rating', async () => {
  const w = ibisWorld();
  w.record.content.states = { 'w-a': { box: 2, streak: 0, last: YESTERDAY } };
  const answer = (correct: boolean) => ({ topic: 'Familie', level: 1, correct, attempts: 1, wordId: 'w-a' });
  w.record.sessions.push({
    subject: 'fr',
    mode: 'tutor',
    date: YESTERDAY,
    total: 5,
    correct: 0,
    stars: 0,
    tasks: [1, 2, 3, 4, 5].map(() => answer(false)),
  } as never);
  w.ratings.files.set(KID, { 'tp-a': { level: 'known', date: addDays(TODAY, -2) } });
  await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a'] });
  assert.equal(w.talk.forms.length, 1, 'the answers after the old rating differ from «kann ich»');
  w.ratings.files.set(KID, { 'tp-a': { level: 'unsure', date: TODAY } });
  assert.equal(await w.tool(AskSelfRatingCommand, { text: '', topicIds: ['tp-a'] }), ALL_ANSWERED);
  assert.equal(w.talk.forms.length, 1);
});
