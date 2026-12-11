import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanTemplate, RepresentationError } from './template.ts';

const base = {
  name: 'T',
  size: [100, 40],
  alt: 'Bild',
  params: {},
  draw: [{ type: 'line', from: [0, 0], to: [10, 0] }],
};

test('a template keeps only known keys and blocks', () => {
  const clean = cleanTemplate({
    ...base,
    script: 'x',
    draw: [{ type: 'line', from: [0, 0], to: [1, 1], onclick: 'x' }],
  });
  assert.deepEqual(clean.draw, [{ type: 'line', from: [0, 0], to: [1, 1] }]);
  assert.equal('script' in clean, false);
});

test('unknown blocks, free svg and markup in texts are refused', () => {
  const refused = (draw: unknown[]) => assert.throws(() => cleanTemplate({ ...base, draw }), RepresentationError);
  refused([{ type: 'svg', svg: '<svg/>' }]);
  refused([{ type: 'image', href: 'x.png' }]);
  refused([{ type: 'text', at: [0, 0], text: '<script>alert(1)</script>' }]);
  refused([{ type: 'formula', at: [0, 0], tex: '\\href{javascript:x}{a}' }]);
  refused([{ type: 'line', from: [0, 0], to: ['window.close()', 0] }]);
  assert.throws(() => cleanTemplate({ ...base, alt: '<b>x</b>' }), RepresentationError);
});

test('limits hold for size, blocks and nesting', () => {
  assert.throws(() => cleanTemplate({ ...base, size: [1000, 40] }), RepresentationError);
  const many = Array.from({ length: 301 }, () => base.draw[0]);
  assert.throws(() => cleanTemplate({ ...base, draw: many }), RepresentationError);
  let deep: unknown = base.draw[0];
  for (let i = 0; i < 6; i++) deep = { type: 'group', items: [deep] };
  assert.throws(() => cleanTemplate({ ...base, draw: [deep] }), RepresentationError);
});

test('params need a type and a range, lets may not hide a param', () => {
  assert.throws(
    () => cleanTemplate({ ...base, params: { a: { type: 'number', min: 5, max: 1 } } }),
    RepresentationError,
  );
  assert.throws(() => cleanTemplate({ ...base, params: { a: { type: 'code' } } }), RepresentationError);
  assert.throws(
    () => cleanTemplate({ ...base, params: { a: { type: 'number', min: 0, max: 1 } }, let: { a: '1' } }),
    RepresentationError,
  );
});

test('answers need a known type and an answer of the right form', () => {
  const answers = (a: unknown) => cleanTemplate({ ...base, answers: [a] });
  assert.equal(answers({ type: 'input', id: 'a', at: [0, 0], kind: 'number', answer: '1 + 1' }).answers?.length, 1);
  assert.throws(() => answers({ type: 'input', id: 'a', at: [0, 0], kind: 'html', answer: 1 }), RepresentationError);
  assert.throws(
    () => answers({ type: 'point', id: 'a', line: { from: [0, 0], to: [1, 0], min: 0, max: 1 }, answer: 1 }),
    RepresentationError,
  );
  assert.throws(
    () =>
      answers({
        type: 'regions',
        id: 'a',
        shapes: [
          {
            points: [
              [0, 0],
              [1, 0],
              [1, 1],
            ],
          },
        ],
        answer: 2,
      }),
    RepresentationError,
  );
  assert.throws(() => answers({ type: 'drag', id: 'a', answer: 1 }), RepresentationError);
});

test('names, block types and functions never reach inherited members', () => {
  const base = { name: 'T', size: [40, 20], alt: 'Bild' };
  assert.throws(() => cleanTemplate({ ...base, draw: [{ type: 'constructor' }] }), RepresentationError);
  assert.throws(() => cleanTemplate({ ...base, answers: [{ type: 'toString' }] }), RepresentationError);
  assert.throws(
    () => cleanTemplate({ ...base, draw: [{ type: 'text', at: [0, 0], text: '{constructor(1)}' }] }),
    RepresentationError,
  );
  assert.throws(
    () => cleanTemplate({ ...base, draw: [{ type: 'formula', at: [0, 0], tex: '\\htmlStyle{color:red}{x}' }] }),
    RepresentationError,
  );
});
