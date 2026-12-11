import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluate, ExpressionError, formatNumber, interpolate, namesIn, parseExpression } from './expression.ts';

const calc = (src: string, scope = {}) => evaluate(parseExpression(src), scope);

test('arithmetic follows the usual order, with power before times and ternary last', () => {
  assert.equal(calc('1 + 2 * 3'), 7);
  assert.equal(calc('2 ^ 3 ^ 2'), 512);
  assert.equal(calc('-2 ^ 2'), -4);
  assert.equal(calc('2 ^ -1'), 0.5);
  assert.equal(calc('(1 + 2) * 3'), 9);
  assert.equal(calc('7 % 3'), 1);
  assert.equal(calc('1 < 2 && 3 >= 3 ? 10 : 20'), 10);
});

test('names come from the scope, lists have places and functions are a fixed small set', () => {
  assert.equal(calc('a[1] + len(a)', { a: [4, 5, 6] }), 8);
  assert.equal(calc('round(0.1 + 0.2, 2)'), 0.3);
  assert.equal(calc('letter(2)'), 'C');
  assert.equal(calc('fixed(5, 2)'), '5.00');
  assert.equal(calc('sum(j, 0, 2, choose(2, j) * b[j])', { b: [3, 5, 2] }), 15);
  assert.equal(Math.round(calc('sin(90)') as number), 1);
  assert.equal(calc("m < 10 ? '0' : ''", { m: 5 }), '0');
});

test('unknown names, unknown functions, code and endless sums are refused', () => {
  assert.throws(() => calc('x + 1'), ExpressionError);
  assert.throws(() => calc('alert(1)'), ExpressionError);
  assert.throws(() => calc('a.constructor'), ExpressionError);
  assert.throws(() => calc('`x`'), ExpressionError);
  assert.throws(() => calc('1 / 0'), ExpressionError);
  assert.throws(() => calc('sum(j, 0, 100000, j)'), ExpressionError);
  assert.throws(() => calc('1'.repeat(400)), ExpressionError);
  assert.throws(() => calc('('.repeat(50) + '1' + ')'.repeat(50)), ExpressionError);
});

test('names in an expression leave out the names a sum binds', () => {
  assert.deepEqual(namesIn(parseExpression('sum(j, 0, n, b[j]) + x')).sort(), ['b', 'n', 'x']);
});

test('numbers print without float noise and with a decimal point', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0.3');
  assert.equal(formatNumber(-0), '0');
  assert.equal(interpolate('{a} und {a * 2}', { a: 1.25 }), '1.25 und 2.5');
});
