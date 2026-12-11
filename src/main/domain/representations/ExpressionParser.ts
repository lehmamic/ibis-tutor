import { ExpressionError } from './ExpressionError.ts';
import { BINARY, EXPRESSION_LIMITS, FUNCTIONS, type Node, own, type Token } from './expressionSyntax.ts';

export class ExpressionParser {
  private i = 0;
  private readonly ts: Token[];

  constructor(ts: Token[]) {
    this.ts = ts;
  }

  parse(): Node {
    const node = this.ternary(0);
    if (this.i < this.ts.length) throw new ExpressionError(`Unexpected "${this.ts[this.i].v}".`);
    return node;
  }

  private peek(): Token | undefined {
    return this.ts[this.i];
  }

  private take(op?: string): Token {
    const t = this.ts[this.i];
    if (!t) throw new ExpressionError('The expression ends too early.');
    if (op !== undefined && (t.k !== 'op' || t.v !== op)) throw new ExpressionError(`Expected "${op}".`);
    this.i++;
    return t;
  }

  private isOp(op: string): boolean {
    const t = this.peek();
    return !!t && t.k === 'op' && t.v === op;
  }

  private guard(depth: number): void {
    if (depth > EXPRESSION_LIMITS.depth) throw new ExpressionError('The expression is nested too deeply.');
  }

  private ternary(depth: number): Node {
    this.guard(depth);
    const c = this.binary(0, depth + 1);
    if (!this.isOp('?')) return c;
    this.take('?');
    const a = this.ternary(depth + 1);
    this.take(':');
    const b = this.ternary(depth + 1);
    return { t: 'if', c, a, b };
  }

  private binary(min: number, depth: number): Node {
    this.guard(depth);
    let left = this.unary(depth + 1);
    for (;;) {
      const t = this.peek();
      const prec = t?.k === 'op' ? BINARY[t.v] : undefined;
      if (prec === undefined || prec < min) return left;
      this.i++;
      const right = this.binary(prec + 1, depth + 1);
      left = { t: 'bin', op: t!.v, a: left, b: right };
    }
  }

  private unary(depth: number): Node {
    this.guard(depth);
    if (this.isOp('-') || this.isOp('!')) {
      const op = this.take().v as '-' | '!';
      return { t: 'unary', op, a: this.unary(depth + 1) };
    }
    if (this.isOp('+')) {
      this.take();
      return this.unary(depth + 1);
    }
    return this.power(depth + 1);
  }

  private power(depth: number): Node {
    const base = this.postfix(depth + 1);
    if (!this.isOp('^')) return base;
    this.take('^');
    return { t: 'bin', op: '^', a: base, b: this.unary(depth + 1) };
  }

  private postfix(depth: number): Node {
    let node = this.primary(depth);
    while (this.isOp('[')) {
      this.take('[');
      const i = this.ternary(depth + 1);
      this.take(']');
      node = { t: 'index', a: node, i };
    }
    return node;
  }

  private primary(depth: number): Node {
    this.guard(depth);
    const t = this.take();
    if (t.k === 'num') return { t: 'num', v: Number(t.v) };
    if (t.k === 'str') return { t: 'str', v: t.v };
    if (t.k === 'op' && t.v === '(') {
      const inner = this.ternary(depth + 1);
      this.take(')');
      return inner;
    }
    if (t.k !== 'id') throw new ExpressionError(`Unexpected "${t.v}".`);
    if (t.v === 'pi') return { t: 'num', v: Math.PI };
    if (!this.isOp('(')) return { t: 'id', name: t.v };
    return this.call(t.v, depth + 1);
  }

  private call(fn: string, depth: number): Node {
    this.take('(');
    if (fn === 'sum') {
      const name = this.take();
      if (name.k !== 'id') throw new ExpressionError('sum(name, from, to, expression) needs a name first.');
      this.take(',');
      const from = this.ternary(depth);
      this.take(',');
      const to = this.ternary(depth);
      this.take(',');
      const body = this.ternary(depth);
      this.take(')');
      return { t: 'sum', name: name.v, from, to, body };
    }
    const arity = own(FUNCTIONS, fn);
    if (!arity) throw new ExpressionError(`Unknown function "${fn}".`);
    const args: Node[] = [];
    if (!this.isOp(')')) {
      args.push(this.ternary(depth));
      while (this.isOp(',')) {
        this.take(',');
        args.push(this.ternary(depth));
      }
    }
    this.take(')');
    if (args.length < arity[0] || args.length > arity[1])
      throw new ExpressionError(`Function "${fn}" takes ${arity[0]} to ${arity[1]} values.`);
    return { t: 'call', fn, args };
  }
}
