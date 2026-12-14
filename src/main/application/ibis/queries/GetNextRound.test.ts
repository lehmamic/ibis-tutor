import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { GetNextRoundQuery, type nextRoundArgs } from './GetNextRound.ts';

type Ask = Partial<Record<keyof typeof nextRoundArgs, string | number | boolean>> & { subjectId: string };

const ask = (w: ReturnType<typeof ibisWorld>, input: Ask) =>
  w.as('ibis').send(GetNextRoundQuery, { kidId: KID, ...input } as never);

const ids = (round: Awaited<ReturnType<typeof ask>>) => round.map((x) => ('wordId' in x ? x.wordId : x.taskId));

test('the next round of a subject names each item with its method and reason, in order', async () => {
  const w = ibisWorld();
  w.record.content.states = { a1: { box: 1, streak: 0, last: TODAY, missed: true } };
  const round = await ask(w, { subjectId: 'fr' });
  assert.deepEqual(ids(round), ['a1', 'w-a', 'w-b', 'a2', 'b1']);
  assert.deepEqual(round[0], {
    taskId: 'a1',
    topic: 'Familie',
    level: 2,
    kind: 'word',
    question: 'Frage a1',
    method: 'Karteikasten',
    reason: 'again after a mistake',
  });
  assert.deepEqual(round[1], {
    wordId: 'w-a',
    german: 'die Mutter',
    method: 'Karteikasten',
    reason: 'never practised',
  });
  assert.ok(!JSON.stringify(round).includes('sol-'), 'no solutions in the list');
});

test('a step, a goal or a topic narrows the round', async () => {
  const w = ibisWorld();
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', stepId: 's-1' })).sort(), ['a1', 'a2', 'w-a']);
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', goalId: 'g-1' })).sort(), ['a1', 'a2', 'w-a']);
  assert.deepEqual(ids(await ask(w, { subjectId: 'fr', topicId: 'tp-b' })).sort(), ['b1', 'w-b']);
  assert.equal((await ask(w, { subjectId: 'fr', limit: 1 })).length, 1);
});

test('a step with wholeSubject brings the whole subject', async () => {
  const w = ibisWorld();
  const round = await ask(w, { subjectId: 'fr', stepId: 's-1', wholeSubject: true });
  assert.deepEqual(ids(round).sort(), ['a1', 'a2', 'b1', 'w-a', 'w-b']);
});

test('an unknown subject or a limit out of range is rejected', async () => {
  const w = ibisWorld();
  await assert.rejects(ask(w, { subjectId: 'de' }));
  await assert.rejects(ask(w, { subjectId: 'fr', limit: 99 }));
});
