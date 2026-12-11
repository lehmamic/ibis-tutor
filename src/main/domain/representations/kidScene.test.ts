import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fieldGuide, kidScene, solutionLine } from './kidScene.ts';
import { resolveRepresentation } from './resolve.ts';
import { cleanTemplate } from './template.ts';

const scene = resolveRepresentation({
  template: cleanTemplate({
    name: 'T',
    size: [60, 20],
    alt: 'Zahlenstrahl',
    params: { v: { type: 'number', min: 0, max: 9 } },
    draw: [{ type: 'line', from: [0, 10], to: [60, 10] }],
    answers: [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: 'v' }],
  }),
  values: { v: 7 },
});

test('the kid never gets the answer of an open task', () => {
  assert.equal(JSON.stringify(kidScene(scene, false)).includes('7'), false);
  assert.equal(kidScene(scene, true).fields[0].solution, 7);
});

test('the solution line and the field guide name every field', () => {
  assert.equal(solutionLine(scene), 'A = 7');
  assert.deepEqual(fieldGuide(scene), [{ id: 'a', label: 'A', kind: 'number' }]);
});
