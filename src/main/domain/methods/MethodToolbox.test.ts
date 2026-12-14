import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleMethod } from '../../../../test/fakes/methods.ts';
import { daysBetween } from '../../../shared/contracts/dates.ts';
import { FlashcardBox } from './FlashcardBox.ts';
import { MethodToolbox } from './MethodToolbox.ts';

const toolbox = new MethodToolbox([new FlashcardBox(daysBetween), sampleMethod]);

test('a topic uses the method it names', () => {
  assert.equal(toolbox.ofTopic({ method: sampleMethod.id }), sampleMethod);
  assert.ok(toolbox.has(sampleMethod.id));
});

test('a topic without a method or with an unknown one uses the first method', () => {
  for (const topic of [undefined, {}, { method: 'from-a-newer-version' }])
    assert.equal(toolbox.ofTopic(topic).id, 'flashcards');
  assert.ok(!toolbox.has('from-a-newer-version'));
});

test('the toolbox lists the id and name of every method', () => {
  assert.deepEqual(toolbox.list(), [
    { id: 'flashcards', name: 'Karteikasten' },
    { id: sampleMethod.id, name: sampleMethod.name },
  ]);
});
