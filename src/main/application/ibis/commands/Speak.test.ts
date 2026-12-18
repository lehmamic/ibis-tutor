import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { ShowTaskCommand } from './ShowTask.ts';
import { NO_SPEAKING_IN_TEST, SpeakCommand, SPEAKS_THE_SOLUTION } from './Speak.ts';

test('Ibis reads a short text aloud in its language', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(SpeakCommand, { text: 'Très bien !', lang: 'fr_fr' });
  assert.deepEqual(episode.spoken, [{ lang: 'fr-FR', lines: [{ text: 'Très bien !' }] }]);
  await assert.rejects(w.tool(SpeakCommand, { text: 'Hallo', lang: 'Französisch' }), /language tag/);
});

test('the solution of an open task is not read aloud, after the task it is', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { wordId: 'w-a' });
  const solution = { text: 'Écoute : la mere !', lang: 'fr-FR' };
  await assert.rejects(w.tool(SpeakCommand, solution), { message: SPEAKS_THE_SOLUTION });
  assert.deepEqual(episode.spoken, []);
  await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: 'la mère' } });
  await w.tool(SpeakCommand, solution);
  assert.equal(episode.spoken.length, 1);
});

test('a practice test gets no help by ear', async () => {
  const w = ibisWorld();
  await w.start({ subjectId: 'fr', mode: 'test' });
  await assert.rejects(w.tool(SpeakCommand, { text: 'Bonjour', lang: 'fr-FR' }), { message: NO_SPEAKING_IN_TEST });
});

test('the solution of a task that waits behind a shown solution is not read aloud', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  for (const text of ['x', 'y', 'z'])
    await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text } });
  const next = await w.tool(ShowTaskCommand, { wordId: 'w-a' });
  assert.equal(next.held, true);
  await assert.rejects(w.tool(SpeakCommand, { text: 'la mère', lang: 'fr-FR' }), { message: SPEAKS_THE_SOLUTION });
  assert.deepEqual(episode.spoken, []);
});
