import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ActInPracticeCommand } from '../commands/ActInPractice.ts';
import { ShowTaskCommand } from '../commands/ShowTask.ts';
import { GetPracticeRoundQuery } from './GetPracticeRound.ts';

const round = async (w: ReturnType<typeof ibisWorld>, limit?: number) =>
  (await w.tool(GetPracticeRoundQuery, limit ? { limit } : {})).items.map((x) => ('wordId' in x ? x.wordId : x.taskId));

async function answer(w: ReturnType<typeof ibisWorld>, taskId: string, ...texts: string[]) {
  await w.tool(ShowTaskCommand, { taskId });
  for (const text of texts) {
    await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text } });
  }
}

test('a practice gets the round of its scope only, and its items may be shown', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  assert.deepEqual(await round(w), ['w-a', 'a1', 'a2']);
  await w.tool(ShowTaskCommand, { wordId: 'w-a' });
  const whole = ibisWorld();
  await whole.start({ subjectId: 'fr' });
  assert.equal((await round(whole, 1)).length, 1);
});

test('a practice whose step was replaced keeps its one topic, even in Halten', async () => {
  const w = ibisWorld();
  await w.start({ stepId: 's-1' });
  const secure = { box: 5, streak: 0, last: TODAY, counted: TODAY };
  w.record.content.states = { a1: secure, a2: secure, 'w-a': secure };
  w.goals.seed(KID, { ...w.goals.of(KID), plan: [] });
  const items = await round(w);
  assert.ok(items.length && items.every((id) => ['a1', 'a2', 'w-a'].includes(id)), items.join());
});

test('a miss in the running practice brings the item back after three others, and nothing is saved yet', async () => {
  const w = ibisWorld();
  await w.start({ subjectId: 'fr', wholeSubject: true });
  assert.deepEqual(await round(w), ['w-a', 'w-b', 'a1', 'b1', 'a2']);
  await answer(w, 'a1', 'nein', 'nein', 'nein');
  const next = await round(w);
  assert.ok(next.indexOf('a1') >= 3, next.join());
  assert.deepEqual(w.record.content.states, {});
});

test('a running practice names its planned amount, from the step or the given minutes', async () => {
  const w = ibisWorld();
  await w.start({ stepId: 's-1' });
  assert.deepEqual((await w.tool(GetPracticeRoundQuery, {})).planned?.minutes, 15);
  assert.deepEqual((await w.tool(GetPracticeRoundQuery, { minutes: 30 })).planned?.minutes, 30);
});
