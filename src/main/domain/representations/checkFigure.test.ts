import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ANSWER_ALL, checkFigure, missingFields } from './checkFigure.ts';
import { resolveRepresentation } from './resolve.ts';
import { cleanTemplate } from './template.ts';

const scene = resolveRepresentation({
  template: cleanTemplate({
    name: 'T',
    size: [100, 60],
    alt: 'Bild',
    params: {},
    draw: [{ type: 'line', from: [0, 0], to: [1, 0] }],
    answers: [
      { type: 'input', id: 'n', label: 'A', at: [10, 10], kind: 'number', answer: '1.5' },
      { type: 'input', id: 'w', label: 'B', at: [30, 10], kind: 'word', answer: 'drei|3' },
      { type: 'input', id: 'f', label: 'C', at: [50, 10], kind: 'fraction', answer: '3 / 4' },
      { type: 'pointer', id: 'z', label: 'Zeiger', center: [50, 40], length: 10, snap: 30, answer: 90 },
      {
        type: 'regions',
        id: 'r',
        label: 'Teile',
        shapes: [{ rect: { at: ['k * 10', 50], size: [10, 5] }, repeat: { count: 4 } }],
        answer: { count: 3 },
      },
      {
        type: 'segment',
        id: 's',
        label: 'Strecke',
        grid: { at: [0, 0], cols: 5, rows: 5, cell: 5 },
        answer: { length: 5 },
      },
    ],
  }),
  values: {},
});

const right = {
  n: '1,5',
  w: '3',
  f: '6/8',
  z: 450,
  r: [0, 2, 3],
  s: [
    [0, 0],
    [3, 4],
  ],
};

test('all fields right is right; equal fractions, a comma and a full turn count', () => {
  assert.deepEqual(checkFigure(scene, JSON.stringify(right)), { ok: true });
});

test('a wrong field is named in the hint and listed', () => {
  const r = checkFigure(scene, JSON.stringify({ ...right, n: '2', z: 100 }));
  assert.equal(r.ok, false);
  assert.deepEqual(r.fields, ['n', 'z']);
  assert.match(r.hint ?? '', /^Schau nochmal bei A, Zeiger\./);
});

test('a fraction field explains what to write', () => {
  assert.match(checkFigure(scene, JSON.stringify({ ...right, f: 'drei Viertel' })).hint ?? '', /3\/4/);
});

test('missing fields are found before checking, and no JSON is no answer', () => {
  assert.deepEqual(missingFields(scene, JSON.stringify({ n: '1.5' })), ['B', 'C', 'Zeiger', 'Strecke']);
  assert.deepEqual(checkFigure(scene, 'hallo'), { ok: false, hint: ANSWER_ALL });
});

test('a segment with one end is missing, and answer ids never reach inherited members', () => {
  const half = JSON.stringify({ ...right, s: [[0, 0]] });
  assert.deepEqual(missingFields(scene, half), ['Strecke']);
  assert.deepEqual(missingFields(scene, JSON.stringify(right)), []);
  const named = resolveRepresentation({
    template: cleanTemplate({
      name: 'T',
      size: [40, 20],
      alt: 'Bild',
      draw: [{ type: 'line', from: [0, 0], to: [1, 0] }],
      answers: [{ type: 'input', id: 'toString', at: [20, 10], kind: 'number', answer: 2 }],
    }),
    values: {},
  });
  assert.deepEqual(missingFields(named, '{}'), ['toString']);
  assert.equal(checkFigure(named, '{}').ok, false);
});
