import assert from 'node:assert/strict';
import { test } from 'node:test';

import { strictSchema } from './codexSchema.ts';

test('every object names all its properties as required and closes the rest, also in lists and definitions', () => {
  const word = {
    type: 'object',
    properties: { text: { type: 'string' }, type: { type: 'string' } },
    required: ['text'],
  };
  const strictWord = { ...word, required: ['text', 'type'], additionalProperties: false };
  const schema = { type: 'object', properties: { words: { type: 'array', items: word } }, $defs: { word } };
  assert.deepEqual(strictSchema(schema), {
    type: 'object',
    properties: { words: { type: 'array', items: strictWord } },
    $defs: { word: strictWord },
    required: ['words'],
    additionalProperties: false,
  });
});

test('an object without properties is closed, and other values stay', () => {
  assert.deepEqual(strictSchema({ type: 'object' }), {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  });
  assert.deepEqual(strictSchema({ type: 'string', enum: ['a', 'b'] }), { type: 'string', enum: ['a', 'b'] });
});
