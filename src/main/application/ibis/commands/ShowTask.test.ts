import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { FRENCH, listeningQuestion } from '../../../../../test/fakes/listening.ts';
import { REPEATS_HOMEWORK } from '../../methods/homeworkNow.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { FinishSessionCommand } from './FinishSession.ts';
import { ListPracticeTasksCommand } from './ListPracticeTasks.ts';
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

function threeQuestions(mode: 'learn' | 'test' = 'learn') {
  const w = ibisWorld();
  w.record.content.subjects = [{ id: 'fr', name: 'Französisch', languages: [FRENCH], listening: true }] as never;
  w.record.content.tasks = ['q1', 'q2', 'q3'].map((id) => listeningQuestion(id));
  const ask = async (taskId: string) => {
    await w.tool(ShowTaskCommand, { taskId });
    await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text: 'Lou' } });
  };
  return { w, ask, start: () => w.start({ subjectId: 'fr', topicId: 'tp-a', mode }) };
}

test('the text of a listening comprehension shows after the one question this practice has', async () => {
  const { ask, start } = threeQuestions();
  const episode = await start();
  await ask('q2');
  assert.deepEqual(episode.view.task?.listen?.transcript?.lines, [{ speaker: 'Lou', text: 'Il pleut.' }]);
});

test('with every question listed the text waits for the last one, and a practice test never shows it', async () => {
  for (const mode of ['learn', 'test'] as const) {
    const { w, ask, start } = threeQuestions(mode);
    const episode = await start();
    await w.tool(ListPracticeTasksCommand, { limit: 10 });
    for (const id of ['q1', 'q2']) {
      await ask(id);
      assert.equal(episode.view.task?.listen?.transcript, undefined);
    }
    await ask('q3');
    assert.equal(!!episode.view.task?.listen?.transcript, mode === 'learn');
  }
});

test('a task of the open homework is refused, after two weeks it is shown', async () => {
  const w = ibisWorld();
  await w.start();
  w.jobs.files.set('job-hw', homeworkJob(['Frage a1']));
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1' }), { message: REPEATS_HOMEWORK.message });
  assert.ok(await w.tool(ShowTaskCommand, { taskId: 'a2' }));
  w.jobs.files.set('job-hw', homeworkJob(['Frage a1'], { created: '2026-11-22T08:00:00.000Z' }));
  assert.ok(await w.tool(ShowTaskCommand, { taskId: 'a1' }));
});
