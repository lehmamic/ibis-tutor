import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { FRENCH } from '../../../../../test/fakes/listening.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { FinishSessionCommand } from './FinishSession.ts';
import { NOT_AUDIBLE, ShowTaskCommand } from './ShowTask.ts';

test('a shown task goes to the screen without its solution, and Claude gets the solution', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1', wordId: 'w-a' }), /either taskId or wordId/);
  const shown = await w.tool(ShowTaskCommand, { taskId: 'a1' });
  assert.deepEqual(shown.solutions, ['sol-a1']);
  assert.equal(shown.onScreen, 'Frage a1');
  assert.equal(episode.view.task?.state, 'ask');
  assert.ok(!JSON.stringify(episode.view).includes('sol-a1'));
  const word = await w.tool(ShowTaskCommand, { wordId: 'w-a' });
  assert.deepEqual(word.solutions, ['la mère']);
});

test('a topic practice shows only tasks and words of its topics, and never one of another subject', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'b1' }), /Not found/);
  await assert.rejects(w.tool(ShowTaskCommand, { wordId: 'w-b' }), /Not found/);
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'm1' }), /Not found/);
});

test('a finished practice shows nothing more', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  episode.finished({ summary: '', right: 0, total: 0 });
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1' }, episode), /The session is finished/);
});

test('after a right answer the next task comes at once', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: 'sol-a1' } });
  const next = await w.tool(ShowTaskCommand, { taskId: 'a2' });
  assert.equal(next.held, undefined);
  assert.equal(episode.view.task?.shownId, next.shownId);
});

test('Ibis shows a word by ear: the screen holds no text, Ibis knows it, and the answer counts for that direction', async () => {
  const w = ibisWorld();
  const tagged = { questionLang: 'de-CH', answerLang: 'fr-FR' };
  w.record.content.words = w.record.content.words.map((x) => ({ ...x, ...tagged }));
  w.record.content.subjects = [{ id: 'fr', name: 'Französisch', languages: [FRENCH] }] as never;
  const episode = await w.start({ subjectId: 'fr', topicId: 'tp-a' });
  const args = { wordId: 'w-a', direction: 'hear-write' as const };
  await assert.rejects(w.tool(ShowTaskCommand, args), { message: NOT_AUDIBLE });
  w.record.content.subjects[0].listening = true;
  const shown = await w.tool(ShowTaskCommand, args);
  assert.deepEqual([shown.heard, shown.solutions], [[{ text: 'la mère' }], ['la mère']]);
  assert.ok(!/mère|Mutter/.test(JSON.stringify(episode.view.task)));
  await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: 'la mère' } });
  assert.deepEqual(episode.view.task?.listen?.transcript?.lines, [{ text: 'la mère' }]);
  await w.tool(FinishSessionCommand, { summary: 'Gut gehört.' });
  assert.deepEqual(Object.keys(w.record.content.states), ['w-a~hear-write']);
});
