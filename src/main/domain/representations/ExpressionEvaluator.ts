import { ExpressionError } from './ExpressionError.ts';
import { EXPRESSION_LIMITS, type Node, own, type Scope, type StepBudget, type Value } from './expressionSyntax.ts';

const RAD = Math.PI / 180;

export class ExpressionEvaluator {
  private readonly budget: StepBudget;

  constructor(budget: StepBudget = { steps: 0 }) {
    this.budget = budget;
  }

  run(node: Node, scope: Scope): Value {
    if (++this.budget.steps > EXPRESSION_LIMITS.steps)
      throw new ExpressionError('The calculation takes too many steps.');
    switch (node.t) {
      case 'num':
      case 'str':
        return node.v;
      case 'id': {
        const v = own(scope, node.name);
        if (v === undefined) throw new ExpressionError(`Unknown name "${node.name}".`);
        return v;
      }
      case 'unary': {
        const a = this.num(node.a, scope);
        return node.op === '-' ? -a : a ? 0 : 1;
      }
      case 'bin':
        return this.binary(node, scope);
      case 'if':
        return this.num(node.c, scope) ? this.run(node.a, scope) : this.run(node.b, scope);
      case 'index': {
        const list = this.run(node.a, scope);
        if (!Array.isArray(list)) throw new ExpressionError('Only a list of numbers has places [i].');
        const i = Math.round(this.num(node.i, scope));
        const v = (list as readonly number[])[i];
        if (v === undefined) throw new ExpressionError(`The list has no place ${i}.`);
        return v;
      }
      case 'call':
        return this.call(node.fn, node.args, scope);
      case 'sum': {
        const from = Math.round(this.num(node.from, scope)),
          to = Math.round(this.num(node.to, scope));
        if (to - from > EXPRESSION_LIMITS.sumRange) throw new ExpressionError('sum() runs over too many numbers.');
        let total = 0;
        for (let k = from; k <= to; k++) total += this.num(node.body, { ...scope, [node.name]: k });
        return total;
      }
    }
  }

  num(node: Node, scope: Scope): number {
    const v = this.run(node, scope);
    if (typeof v !== 'number') throw new ExpressionError('A calculation needs numbers, not texts or lists.');
    if (!Number.isFinite(v)) throw new ExpressionError('A calculation gave no valid number (division by 0?).');
    return v;
  }

  private binary(node: Extract<Node, { t: 'bin' }>, scope: Scope): Value {
    if (node.op === '&&') return this.num(node.a, scope) && this.num(node.b, scope) ? 1 : 0;
    if (node.op === '||') return this.num(node.a, scope) || this.num(node.b, scope) ? 1 : 0;
    if (node.op === '==' || node.op === '!=') {
      const a = this.run(node.a, scope),
        b = this.run(node.b, scope);
      const same = typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b;
      return (node.op === '==') === same ? 1 : 0;
    }
    const a = this.num(node.a, scope),
      b = this.num(node.b, scope);
    const result = binaryNumber(node.op, a, b);
    if (!Number.isFinite(result)) throw new ExpressionError('A calculation gave no valid number (division by 0?).');
    return result;
  }

  private call(fn: string, args: Node[], scope: Scope): Value {
    if (fn === 'len') {
      const v = this.run(args[0], scope);
      if (typeof v === 'number') throw new ExpressionError('len() needs a list or a text.');
      return v.length;
    }
    const n = args.map((a) => this.num(a, scope));
    switch (fn) {
      case 'min':
        return Math.min(...n);
      case 'max':
        return Math.max(...n);
      case 'abs':
        return Math.abs(n[0]);
      case 'round': {
        const f = 10 ** Math.max(0, Math.min(9, Math.round(n[1] ?? 0)));
        return Math.round(n[0] * f + Math.sign(n[0]) * 1e-9) / f;
      }
      case 'floor':
        return Math.floor(n[0] + 1e-9);
      case 'ceil':
        return Math.ceil(n[0] - 1e-9);
      case 'sqrt':
        if (n[0] < 0) throw new ExpressionError('sqrt() of a negative number.');
        return Math.sqrt(n[0]);
      case 'sin':
        return Math.sin(n[0] * RAD);
      case 'cos':
        return Math.cos(n[0] * RAD);
      case 'letter': {
        const i = Math.round(n[0]);
        if (i < 0 || i > 25) throw new ExpressionError('letter() takes 0 to 25.');
        return String.fromCharCode(65 + i);
      }
      case 'fixed':
        return n[0].toFixed(Math.max(0, Math.min(9, Math.round(n[1]))));
      case 'choose':
        return choose(Math.round(n[0]), Math.round(n[1]));
      case 'gcd':
        return gcd(Math.round(Math.abs(n[0])), Math.round(Math.abs(n[1])));
    }
    throw new ExpressionError(`Unknown function "${fn}".`);
  }
}

function binaryNumber(op: string, a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b;
    case '%':
      return ((a % b) + b) % b;
    case '^':
      return a ** b;
    case '<':
      return a < b - 1e-9 ? 1 : 0;
    case '<=':
      return a <= b + 1e-9 ? 1 : 0;
    case '>':
      return a > b + 1e-9 ? 1 : 0;
    case '>=':
      return a >= b - 1e-9 ? 1 : 0;
  }
  throw new ExpressionError(`Unknown sign "${op}".`);
}

function choose(n: number, k: number): number {
  if (k < 0 || k > n || n > 60) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
