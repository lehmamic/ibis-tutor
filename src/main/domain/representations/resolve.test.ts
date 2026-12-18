import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveRepresentation, sceneOf } from './resolve.ts';
import { cleanTemplate, RepresentationError } from './template.ts';
import type { Primitive, Scene } from './types.ts';

const scene = (template: object, values: Record<string, number> = {}) =>
  resolveRepresentation({
    template: cleanTemplate({ name: 'T', size: [100, 40], alt: 'Bild', params: {}, ...template }),
    values,
  });

const lines = (items: readonly Primitive[]) => items.filter((p) => p.kind === 'line');

test('ticks are spaced exactly and their lengths and labels follow the index', () => {
  const s = scene({
    draw: [
      {
        type: 'ticks',
        from: [10, 20],
        to: [60, 20],
        count: 10,
        length: 'i % 5 == 0 ? 4 : 2',
        labels: { text: '{i / 10}', if: 'i % 5 == 0', offset: [0, 6] },
      },
    ],
  });
  const ticks = lines(s.items);
  assert.equal(ticks.length, 11);
  assert.deepEqual(
    ticks.map((t) => (t.kind === 'line' ? t.from[0] : 0)),
    [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60],
  );
  assert.deepEqual(ticks[0].kind === 'line' && [ticks[0].from[1], ticks[0].to[1]], [18, 22]);
  assert.deepEqual(ticks[1].kind === 'line' && [ticks[1].from[1], ticks[1].to[1]], [19, 21]);
  assert.deepEqual(
    s.items.filter((p) => p.kind === 'text').map((p) => (p.kind === 'text' ? [p.text, p.at[0], p.at[1]] : null)),
    [
      ['0', 10, 26],
      ['0.5', 35, 26],
      ['1', 60, 26],
    ],
  );
});

test('repeat and rotate place a clock face around the centre of its group', () => {
  const s = scene({
    draw: [
      {
        type: 'group',
        at: [50, 20],
        items: [{ type: 'line', from: [0, -10], to: [0, -8], repeat: { count: 4, rotate: 90 } }],
      },
    ],
  });
  assert.deepEqual(
    lines(s.items).map((l) => (l.kind === 'line' ? l.from : null)),
    [
      [50, 10],
      [60, 20],
      [50, 30],
      [40, 20],
    ],
  );
});

test('an arc between two points bulges up for a positive bend and gets an arrow head', () => {
  const s = scene({ draw: [{ type: 'arc', from: [10, 30], to: [30, 30], bend: 5, heads: 'end' }] });
  const arc = s.items[0];
  assert.equal(arc.kind, 'poly');
  if (arc.kind !== 'poly') return;
  assert.deepEqual(arc.points[0], [10, 30]);
  assert.deepEqual(arc.points.at(-1), [30, 30]);
  assert.ok(Math.min(...arc.points.map((p) => p[1])) < 25.01);
  assert.equal(s.items.length, 2);
});

test('values must fit the params', () => {
  const template = {
    params: { a: { type: 'number', min: 0, max: 10, step: 0.5 } },
    draw: [{ type: 'line', from: ['a', 0], to: [10, 0] }],
  };
  assert.equal(scene(template, { a: 2.5 }).items.length, 1);
  assert.throws(() => scene(template, { a: 2.3 }), RepresentationError);
  assert.throws(() => scene(template, { a: 20 }), RepresentationError);
  assert.throws(() => scene(template, {}), RepresentationError);
  assert.throws(() => scene(template, { a: 1, b: 2 }), RepresentationError);
});

test('answers are computed from the rules, and an answer nobody can reach is refused', () => {
  const s = scene(
    {
      params: { v: { type: 'number', min: 0, max: 1, step: 0.1 } },
      draw: [{ type: 'line', from: [0, 10], to: [100, 10] }],
      answers: [
        { type: 'point', id: 'p', line: { from: [0, 10], to: [100, 10], min: 0, max: 1 }, snap: 0.1, answer: 'v' },
      ],
    },
    { v: 0.3 },
  );
  assert.deepEqual(s.fields[0].expected, { kind: 'point-line', value: 0.3 });
  assert.throws(
    () =>
      scene({
        draw: [{ type: 'line', from: [0, 10], to: [100, 10] }],
        answers: [
          { type: 'point', id: 'p', line: { from: [0, 10], to: [100, 10], min: 0, max: 1 }, snap: 0.25, answer: 0.3 },
        ],
      }),
    RepresentationError,
  );
});

test('answer ids are unique after repeats', () => {
  const answers = [{ type: 'input', id: 'a', repeat: { count: 2 }, at: [0, 0], kind: 'number', answer: 'k' }];
  assert.throws(() => scene({ draw: [{ type: 'line', from: [0, 0], to: [1, 0] }], answers }), RepresentationError);
  const ok = scene({ draw: [{ type: 'line', from: [0, 0], to: [1, 0] }], answers: [{ ...answers[0], id: 'a{k}' }] });
  assert.deepEqual(
    ok.fields.map((f) => f.id),
    ['a0', 'a1'],
  );
});

test('too many repeats are refused', () => {
  assert.throws(
    () =>
      scene({ draw: [{ type: 'line', from: [0, 0], to: [1, 0], repeat: [{ count: 200 }, { count: 200, as: 'j' }] }] }),
    RepresentationError,
  );
});

test('a formula keeps its TeX braces and takes values only from #{…}', () => {
  const s = scene(
    {
      name: 'fraction',
      size: [60, 20],
      alt: 'Bruch',
      params: { a: { type: 'number', min: 1, max: 9 } },
      draw: [{ type: 'formula', at: [30, 10], tex: '\\frac{#{a}}{8} + \\sqrt{x^2}' }],
    },
    { a: 3 },
  );
  assert.deepEqual(
    s.items.map((p) => (p.kind === 'formula' ? p.tex : '')),
    ['\\frac{3}{8} + \\sqrt{x^2}'],
  );
  assert.throws(
    () =>
      cleanTemplate({ name: 'f', size: [60, 20], alt: 'x', draw: [{ type: 'formula', at: [0, 0], tex: '#{nope(}' }] }),
    RepresentationError,
  );
});

test('sceneOf gives null for a stored template that no longer resolves', () => {
  const template = cleanTemplate({
    name: 'T',
    size: [40, 20],
    alt: 'Bild',
    params: { a: { type: 'number', min: 1, max: 9 } },
    draw: [{ type: 'text', at: [5, 10], text: '{a}' }],
  });
  assert.equal(sceneOf({ template, values: { a: 99 } }), null);
  assert.equal(sceneOf({ template, values: { a: 3 } })?.items.length, 1);
});

const labelled = (text: string) =>
  cleanTemplate({
    name: 'T',
    size: [40, 20],
    alt: 'Bild',
    params: { a: { type: 'number', min: 1, max: 9 } },
    draw: [{ type: 'text', at: [5, 10], text }],
  });

const textOf = (s: Scene | null) => s?.items.map((p) => (p.kind === 'text' ? p.text : ''));

test('sceneOf resolves equal template and values once, also for a copy read from a file', () => {
  const figure = { template: labelled('{a}'), values: { a: 3 } };
  const first = sceneOf(figure);
  assert.ok(first);
  assert.equal(sceneOf(figure), first);
  assert.equal(sceneOf(JSON.parse(JSON.stringify(figure))), first);
  assert.equal(sceneOf({ ...figure, source: { id: 't', version: 2 } }), first);
});

test('sceneOf gives a new scene for other values or a changed template', () => {
  const figure = { template: labelled('{a}'), values: { a: 3 } };
  assert.deepEqual(textOf(sceneOf(figure)), ['3']);
  assert.deepEqual(textOf(sceneOf({ ...figure, values: { a: 4 } })), ['4']);
  assert.deepEqual(textOf(sceneOf({ ...figure, template: labelled('{a} cm') })), ['3 cm']);
  figure.values.a = 5;
  assert.deepEqual(textOf(sceneOf(figure)), ['5']);
});

test('an inherited name in a text is unknown, and values may not name inherited members', () => {
  assert.throws(() => scene({ draw: [{ type: 'text', at: [0, 10], text: 'Uhr {constructor}' }] }), RepresentationError);
  assert.throws(
    () =>
      scene({ draw: [{ type: 'line', from: [0, 0], to: [1, 0] }] }, { constructor: 1 } as unknown as Record<
        string,
        number
      >),
    RepresentationError,
  );
});

test('one figure has one calculation budget, ticks included', () => {
  const started = Date.now();
  assert.throws(
    () =>
      scene({
        draw: [
          {
            type: 'group',
            repeat: { count: 200 },
            items: [
              { type: 'ticks', from: [0, 10], to: [100, 10], count: 1000, length: 1, skip: 'sum(j, 0, 200, j) > 0' },
            ],
          },
        ],
      }),
    RepresentationError,
  );
  assert.ok(Date.now() - started < 2000);
});

test('an arc may turn at most two full rounds', () => {
  assert.throws(
    () => scene({ draw: [{ type: 'arc', center: [20, 20], r: 10, start: 0, end: 1e12 }] }),
    RepresentationError,
  );
  assert.equal(scene({ draw: [{ type: 'arc', center: [20, 20], r: 10, start: 0, end: 720 }] }).items.length, 1);
});
