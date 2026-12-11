import { ExpressionError } from './ExpressionError.ts';

export type Value = number | string | readonly number[];
export const own = <T>(table: Readonly<Record<string, T>>, key: unknown): T | undefined =>
  typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined;

export type StepBudget = { steps: number };

export type Scope = Readonly<Record<string, Value>>;

export const EXPRESSION_LIMITS = { length: 300, depth: 30, steps: 100_000, sumRange: 200, text: 160 } as const;

export type Node =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'id'; name: string }
  | { t: 'unary'; op: '-' | '!'; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'if'; c: Node; a: Node; b: Node }
  | { t: 'index'; a: Node; i: Node }
  | { t: 'call'; fn: string; args: Node[] }
  | { t: 'sum'; name: string; from: Node; to: Node; body: Node };

export type Token = { k: 'num' | 'str' | 'id' | 'op'; v: string };

const OPERATORS = [
  '&&',
  '||',
  '==',
  '!=',
  '<=',
  '>=',
  '+',
  '-',
  '*',
  '/',
  '%',
  '^',
  '<',
  '>',
  '!',
  '?',
  ':',
  '(',
  ')',
  '[',
  ']',
  ',',
];

export function tokens(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+(\.\d*)?|\.\d+)/.exec(src.slice(i));
    if (num) {
      out.push({ k: 'num', v: num[0] });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
    if (id) {
      out.push({ k: 'id', v: id[0] });
      i += id[0].length;
      continue;
    }
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end < 0) throw new ExpressionError('A text in quotes is not closed.');
      const text = src.slice(i + 1, end);
      if (text.length > EXPRESSION_LIMITS.text) throw new ExpressionError('A text in quotes is too long.');
      out.push({ k: 'str', v: text });
      i = end + 1;
      continue;
    }
    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (!op) throw new ExpressionError(`Unknown sign "${c}".`);
    out.push({ k: 'op', v: op });
    i += op.length;
  }
  return out;
}

export const BINARY: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
  '^': 8,
};

export const FUNCTIONS: Record<string, [number, number]> = {
  min: [1, 20],
  max: [1, 20],
  abs: [1, 1],
  round: [1, 2],
  floor: [1, 1],
  ceil: [1, 1],
  sqrt: [1, 1],
  sin: [1, 1],
  cos: [1, 1],
  len: [1, 1],
  letter: [1, 1],
  fixed: [2, 2],
  choose: [2, 2],
  gcd: [2, 2],
};

export const FUNCTION_NAMES = [...Object.keys(FUNCTIONS), 'sum'];
