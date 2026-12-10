import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ShowSolutionCommand } from './ShowSolution.ts';
import { ShowTaskCommand } from './ShowTask.ts';

test('the solution is shown only for a task on the screen', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await assert.rejects(w.tool(ShowSolutionCommand, {}));
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  assert.match(await w.tool(ShowSolutionCommand, {}), /sol-a1/);
  assert.equal(episode.view.task?.state, 'shown');
  assert.equal(episode.view.task?.solution, 'sol-a1');
});

test('the explanation of Ibis comes with the solution, and the solution stays until «Weiter»', async () => {
  const w = ibisWorld();
  const episode = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  const result = await w.tool(ShowSolutionCommand, { note: '  Hier fehlt das Akzent.  ' });
  assert.match(result, /stays there until the kid presses «Weiter»/);
  assert.deepEqual(episode.said, ['Hier fehlt das Akzent.']);
  assert.equal(episode.view.task?.waiting, true);
});
