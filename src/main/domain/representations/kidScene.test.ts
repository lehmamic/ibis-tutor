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

test('a fraction solution stays a fraction, and "colour any N" shows no fixed areas', () => {
  const scene = resolveRepresentation({
    template: cleanTemplate({
      name: 'T',
      size: [60, 30],
      alt: 'Bild',
      draw: [{ type: 'line', from: [0, 0], to: [1, 0] }],
      answers: [
        { type: 'input', id: 'f', label: 'A', at: [10, 4], kind: 'fraction', answer: '1 / 3' },
        {
          type: 'regions',
          id: 'r',
          label: 'Teile',
          shapes: [{ rect: { at: ['k * 10', 20], size: [10, 5] }, repeat: { count: 4 } }],
          answer: { count: 2 },
        },
      ],
    }),
    values: {},
  });
  const [fraction, regions] = kidScene(scene, true).fields;
  assert.equal(fraction.solution, '1/3');
  assert.match(solutionLine(scene), /A = 1\/3/);
  assert.equal(regions.solution, undefined);
  assert.deepEqual(
    kidScene(scene, false).fields.map((f) => f.required),
    [true, false],
  );
});
