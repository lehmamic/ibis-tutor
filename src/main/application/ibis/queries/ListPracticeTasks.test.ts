import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ShowTaskCommand } from '../commands/ShowTask.ts';
import { ListPracticeTasksQuery } from './ListPracticeTasks.ts';

test('a practice lists the tasks of its scope, and a listed task stays allowed after its topic moved', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  const listed = await w.tool(ListPracticeTasksQuery, {});
  assert.deepEqual(
    listed.tasks.map((t) => t.id),
    ['a1', 'a2'],
  );
  assert.deepEqual((await w.practices.load(KID, 'ibis'))!.toState().listed, ['a1', 'a2']);
  w.record.content.tasks.find((t) => t.id === 'a1')!.topicId = 'tp-b';
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
});

test('without a subject Ibis is asked to choose one first', async () => {
  const w = ibisWorld();
  await w.start({});
  await assert.rejects(w.tool(ListPracticeTasksQuery, {}), /choose_subject/);
});
