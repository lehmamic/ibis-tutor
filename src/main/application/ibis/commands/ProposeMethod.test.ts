import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { sampleMethod } from '../../../../../test/fakes/methods.ts';
import { ProposeMethodCommand } from './ProposeMethod.ts';

test('a proposed method takes effect at once', async () => {
  const w = ibisWorld();
  assert.match(
    await w.tool(ProposeMethodCommand, { topicId: 'tp-a', method: sampleMethod.id }),
    new RegExp(sampleMethod.name),
  );
  const changed = w.topics.topics.find((t) => t.id === 'tp-a');
  assert.deepEqual([changed?.method, changed?.methodBy], [sampleMethod.id, 'ibis']);
});

test('the choice of the parents wins over a proposal', async () => {
  const w = ibisWorld();
  Object.assign(w.topics.topics[0], { method: 'flashcards', methodBy: 'parents' });
  await assert.rejects(
    w.tool(ProposeMethodCommand, { topicId: 'tp-a', method: sampleMethod.id }),
    /parents chose the method «Karteikasten»/,
  );
  assert.equal(w.topics.topics[0].method, 'flashcards');
});

test('an unknown method names the known ones, an unknown topic is refused', async () => {
  const w = ibisWorld();
  await assert.rejects(w.tool(ProposeMethodCommand, { topicId: 'tp-a', method: 'nope' }), /flashcards/);
  await assert.rejects(w.tool(ProposeMethodCommand, { topicId: 'nope', method: 'flashcards' }), /Unknown topic/);
});
