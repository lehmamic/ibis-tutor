import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { cleanTask } from '../src/main/domain/content/variant.ts';
import { checkFigure } from '../src/main/domain/representations/checkFigure.ts';
import { resolveRepresentation } from '../src/main/domain/representations/resolve.ts';
import type { Expected } from '../src/main/domain/representations/types.ts';

const folder = 'claude-plugin/skills/representations/references/examples';
const examples = readdirSync(folder)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ file: f, ...JSON.parse(readFileSync(path.join(folder, f), 'utf8')) }));

const rightValue = (e: Expected): unknown =>
  'value' in e
    ? e.value
    : 'values' in e
      ? e.values[0]
      : 'ids' in e
        ? e.ids
        : 'count' in e
          ? [...Array(e.count).keys()]
          : null;

test('the skill ships the three pattern templates', () => {
  assert.deepEqual(examples.map((e) => e.file).sort(), ['clock.json', 'number-line.json', 'number-pyramid.json']);
});

for (const example of examples)
  test(`${example.file} is a valid task and its own right answers are right`, () => {
    const task = cleanTask({ question: ['?'], representation: { template: example.template, values: example.values } });
    assert.equal(task?.kind, 'representation');
    const scene = resolveRepresentation(task!.representation!);
    const answers = Object.fromEntries(scene.fields.map((f) => [f.id, rightValue(f.expected)]));
    assert.equal(checkFigure(scene, JSON.stringify(answers)).ok, true);
  });

test('the number line has the division of the original sheet: 0.1 steps, long ticks with numbers at whole numbers', () => {
  const ex = examples.find((e) => e.file === 'number-line.json')!;
  const scene = resolveRepresentation({ template: ex.template, values: ex.values });
  const labels = scene.items.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
  assert.deepEqual(labels, ['1', '2', '3', '4', '5', '6', '7', '1.5']);
  const ticks = scene.items.flatMap((p) =>
    p.kind === 'line' && p.from[0] === p.to[0] && p.from[1] < 40 && p.to[1] > 40 ? [p.to[1] - p.from[1]] : [],
  );
  assert.equal(ticks.length, 66);
  assert.equal(ticks.filter((l) => Math.abs(l - 5) < 1e-6).length, 7);
  assert.equal(ticks.filter((l) => Math.abs(l - 3.6) < 1e-6).length, 6);
  assert.deepEqual(
    scene.fields.map((f) => f.expected),
    [2.7, 3.2, 4.5, 5.3, 6.9].map((value) => ({ kind: 'number', value })),
  );
});

test('the pyramid adds the two fields below, the clock reads and sets the same time', () => {
  const pyramid = examples.find((e) => e.file === 'number-pyramid.json')!;
  const p = resolveRepresentation({ template: pyramid.template, values: { base: [3, 5, 2, 4] } });
  assert.deepEqual(
    p.fields.map((f) => rightValue(f.expected)),
    [8, 7, 6, 15, 13, 28],
  );
  const clock = examples.find((e) => e.file === 'clock.json')!;
  const set = resolveRepresentation({ template: clock.template, values: { h: 3, m: 30, mode: 'stellen' } });
  assert.deepEqual(
    set.fields.map((f) => rightValue(f.expected)),
    [105, 180],
  );
});
