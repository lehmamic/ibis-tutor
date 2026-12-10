import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ChooseSubjectCommand } from './ChooseSubject.ts';
import { ShowTaskCommand } from './ShowTask.ts';

test('Ibis chooses a subject until the first task is shown', async () => {
  const w = ibisWorld();
  const episode = await w.start({});
  await assert.rejects(w.tool(ChooseSubjectCommand, { subjectId: 'de' }), /Unknown subject/);
  assert.equal(await w.tool(ChooseSubjectCommand, { subjectId: 'ma' }), 'Subject set: ma');
  assert.equal(episode.view.subject?.id, 'ma');
  await w.tool(ChooseSubjectCommand, { subjectId: 'fr' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await assert.rejects(w.tool(ChooseSubjectCommand, { subjectId: 'ma' }), /fixed once a task was shown/);
});

test('a practice about certain topics keeps its subject', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  await assert.rejects(w.tool(ChooseSubjectCommand, { subjectId: 'ma' }), /subject is fixed/);
});
