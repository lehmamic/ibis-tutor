import assert from 'node:assert/strict';
import { test } from 'node:test';

import { modelScene, ONLY_SHOWS } from './modelScene.ts';

const template = {
  name: 'Strecke',
  size: [60, 20],
  alt: 'Strecke mit Länge {v}',
  params: { v: { type: 'number', min: 1, max: 50 } },
  draw: [{ type: 'line', from: [0, 10], to: ['v', 10] }],
};

test('a model is drawn from its values and has its text for someone who cannot see it', () => {
  const scene = modelScene(template, { v: 30 });
  assert.equal(scene.alt, 'Strecke mit Länge 30');
  assert.equal(scene.items.length, 1);
  assert.deepEqual(scene.fields, []);
});

test('answer fields, wrong values and a broken template are refused with a reason', () => {
  const answers = [{ type: 'input', id: 'a', label: 'A', at: [10, 4], kind: 'number', answer: 'v' }];
  assert.throws(() => modelScene({ ...template, answers }, { v: 3 }), { message: ONLY_SHOWS });
  assert.throws(() => modelScene(template, { v: 99 }), /values\.v must be from 1 to 50/);
  assert.throws(() => modelScene({ name: 'x' }, {}));
});
