import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ShowSolutionCommand } from './ShowSolution.ts';
import { ShowTaskCommand } from './ShowTask.ts';
import { ShowVariantCommand } from './ShowVariant.ts';

test('a variant needs an approved base task of the practice', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-a' });
  const variant = { question: ['Neue Frage'], solutions: ['neu'], hint: '', explain: '' };
  await assert.rejects(w.tool(ShowVariantCommand, { baseTaskId: 'b1', ...variant }), /approved task as its base/);
  const shown = await w.tool(ShowVariantCommand, { baseTaskId: 'a1', ...variant });
  assert.deepEqual(shown.solutions, ['neu']);
  assert.equal(episode.view.task?.state, 'ask');
});

test('a variant shown while the kid reads a solution waits for «Weiter»', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-a' });
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  await w.tool(ShowSolutionCommand, {});
  const variant = { question: ['Neue Frage'], solutions: ['neu'], hint: '', explain: '' };
  const shown = await w.tool(ShowVariantCommand, { baseTaskId: 'a1', ...variant });
  assert.equal(shown.held, true);
  assert.equal(episode.view.task?.solution, 'sol-a1');
});
