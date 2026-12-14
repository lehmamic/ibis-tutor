import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { cleanTask } from '../src/main/domain/content/variant.ts';
import { checkFigure } from '../src/main/domain/representations/checkFigure.ts';
import { modelScene } from '../src/main/domain/representations/modelScene.ts';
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

const MODELS = ['dot-array.json', 'fraction-strips.json', 'number-line-model.json', 'place-value-table.json'];
const isModel = (e: { file: string }) => MODELS.includes(e.file);
const tasks = examples.filter((e) => !isModel(e));
const model = (file: string, values?: Record<string, unknown>) => {
  const example = examples.find((e) => e.file === file)!;
  return modelScene(example.template, values ?? example.values);
};

test('the skill ships three templates for tasks and four that only show something', () => {
  assert.deepEqual(tasks.map((e) => e.file).sort(), ['clock.json', 'number-line.json', 'number-pyramid.json']);
  assert.deepEqual(
    examples
      .filter(isModel)
      .map((e) => e.file)
      .sort(),
    MODELS,
  );
});

for (const example of tasks)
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

test('every model example draws itself without answer fields', () => {
  for (const file of MODELS) {
    const scene = model(file);
    assert.ok(scene.items.length > 0, file);
    assert.ok(scene.alt.length > 10, file);
  }
});

test('the dot array has rows times columns dots, split into two colours', () => {
  const dots = model('dot-array.json', { rows: 3, cols: 8, split: 5 }).items.filter((p) => p.kind === 'circle');
  assert.equal(dots.length, 24);
  assert.equal(dots.filter((d) => d.style.fill === 'accent').length, 15);
});

test('fraction strips have the same length whatever their number of parts, with the counted parts filled', () => {
  const scene = model('fraction-strips.json', { parts: [3, 5], filled: [2, 1] });
  const rects = scene.items.filter((p) => p.kind === 'poly');
  assert.equal(rects.length, 8);
  const xs = (y: number) =>
    rects.filter((r) => Math.min(...r.points.map((p) => p[1])) === y).flatMap((r) => r.points.map((p) => p[0]));
  const rows = [...new Set(rects.map((r) => Math.min(...r.points.map((p) => p[1]))))];
  const lengths = rows.map((y) => Math.round((Math.max(...xs(y)) - Math.min(...xs(y))) * 1000) / 1000);
  assert.deepEqual(lengths, [154, 154]);
  assert.equal(rects.filter((r) => r.style.fill === 'accent').length, 3);
});

test('the place value table puts each digit into its column and leaves leading places empty', () => {
  const texts = (numbers: number[]) =>
    model('place-value-table.json', { high: 1, decimals: 2, numbers })
      .items.flatMap((p) => (p.kind === 'text' ? [p.text] : []))
      .slice(4);
  assert.deepEqual(texts([0.45]), ['0', '4', '5']);
  assert.deepEqual(texts([0.29]), ['0', '2', '9']);
  assert.deepEqual(texts([12.3]), ['1', '2', '3', '0']);
});

test('the jump on the number line starts and ends at its two numbers', () => {
  const scene = model('number-line-model.json', { start: 0, end: 10, tick: 1, label: 5, from: 8, to: 3 });
  const texts = scene.items.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
  assert.deepEqual(texts, ['0', '5', '10', '8', '3']);
  assert.match(scene.alt, /von 8 nach 3/);
  const jump = scene.items.find((p) => p.kind === 'poly')!.points;
  const [from, to] = scene.items.flatMap((p) => (p.kind === 'text' && p.bold ? [p.at[0]] : []));
  assert.ok(from > jump[0][0] && to < jump.at(-1)![0], 'the labels stand outside the arc');
});
