import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { VARIANT_NEEDS_CHECK } from '../../../domain/content/variant.ts';
import { REPEATS_HOMEWORK } from '../../methods/homeworkNow.ts';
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

test('a maths variant without a check, or with one that disagrees, never reaches the screen', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-m' });
  const variant = { baseTaskId: 'm1', question: ['Wie heisst die Form?'], solutions: ['Kreis'], hint: '', explain: '' };
  await assert.rejects(w.tool(ShowVariantCommand, variant), { message: VARIANT_NEEDS_CHECK });
  assert.equal(episode.view.task, undefined);
  const check = { way: 'secondWay' as const, result: 'Kreis' };
  assert.deepEqual((await w.tool(ShowVariantCommand, { ...variant, check })).solutions, ['Kreis']);
});

test('a variant with the numbers of the open homework is refused, with other numbers it is shown', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-m' });
  w.jobs.files.set('job-hw', homeworkJob(['3.4 + 2.75 =']));
  const variant = { baseTaskId: 'm1', hint: '', explain: '' };
  const same = { ...variant, question: ['Wie viel ist 2.75 plus 3.4?'], solutions: ['6.15'] };
  const check = (result: string) => ({ way: 'reverse' as const, result });
  await assert.rejects(w.tool(ShowVariantCommand, { ...same, check: check('6.15') }), {
    message: REPEATS_HOMEWORK.message,
  });
  assert.equal(episode.view.task, undefined);
  const other = { ...variant, question: ['Wie viel ist 2.5 plus 3.1?'], solutions: ['5.6'], check: check('5.6') };
  assert.ok(await w.tool(ShowVariantCommand, other));
});
