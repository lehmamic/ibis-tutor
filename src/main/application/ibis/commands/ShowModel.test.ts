import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ONLY_SHOWS } from '../../../domain/representations/modelScene.ts';
import { NO_MODEL_NOW, ShowModelCommand } from './ShowModel.ts';
import { ShowTaskCommand } from './ShowTask.ts';

const template = {
  name: 'Strecke',
  size: [60, 20],
  alt: 'Strecke',
  params: { v: { type: 'number', min: 1, max: 50 } },
  draw: [{ type: 'line', from: [0, 10], to: ['v', 10] }],
};

test('a model goes to the task on the screen, with its caption', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-m' });
  await w.tool(ShowTaskCommand, { taskId: 'm1' });
  await w.tool(ShowModelCommand, { template, values: { v: 30 }, caption: 'So lang ist es.' });
  assert.equal(episode.models.length, 1);
  assert.equal(episode.models[0].caption, 'So lang ist es.');
  assert.equal(episode.models[0].scene.alt, 'Strecke');
});

test('a model with answer fields or wrong values never reaches the screen', async () => {
  const w = ibisWorld();
  const episode = await w.start({ topicId: 'tp-m' });
  await w.tool(ShowTaskCommand, { taskId: 'm1' });
  const answers = [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: 'v' }];
  await assert.rejects(w.tool(ShowModelCommand, { template: { ...template, answers }, values: { v: 3 } }), {
    message: ONLY_SHOWS,
  });
  await assert.rejects(w.tool(ShowModelCommand, { template, values: { v: 99 } }), /must be from 1 to 50/);
  assert.deepEqual(episode.models, []);
});

test('when the episode cannot show it, Ibis is told why', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-m' });
  await assert.rejects(w.tool(ShowModelCommand, { template, values: { v: 3 } }), { message: NO_MODEL_NOW });
});
