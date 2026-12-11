import { ExpressionError } from './ExpressionError.ts';
import { ExpressionEvaluator } from './ExpressionEvaluator.ts';
import { ExpressionParser } from './ExpressionParser.ts';
import { EXPRESSION_LIMITS, type Node, type Scope, type StepBudget, tokens, type Value } from './expressionSyntax.ts';

export { ExpressionError } from './ExpressionError.ts';
export { EXPRESSION_LIMITS, FUNCTION_NAMES, type Scope, type StepBudget, type Value } from './expressionSyntax.ts';

export type Expression = Node;

export function parseExpression(src: string): Expression {
  if (typeof src !== 'string' || !src.trim()) throw new ExpressionError('An expression is empty.');
  if (src.length > EXPRESSION_LIMITS.length) throw new ExpressionError('An expression is too long.');
  return new ExpressionParser(tokens(src)).parse();
}

export function namesIn(node: Expression, bound: ReadonlySet<string> = new Set()): string[] {
  switch (node.t) {
    case 'num':
    case 'str':
      return [];
    case 'id':
      return bound.has(node.name) ? [] : [node.name];
    case 'unary':
      return namesIn(node.a, bound);
    case 'bin':
      return [...namesIn(node.a, bound), ...namesIn(node.b, bound)];
    case 'if':
      return [...namesIn(node.c, bound), ...namesIn(node.a, bound), ...namesIn(node.b, bound)];
    case 'index':
      return [...namesIn(node.a, bound), ...namesIn(node.i, bound)];
    case 'call':
      return node.args.flatMap((a) => namesIn(a, bound));
    case 'sum': {
      const inner = new Set([...bound, node.name]);
      return [...namesIn(node.from, bound), ...namesIn(node.to, bound), ...namesIn(node.body, inner)];
    }
  }
}

export function evaluate(expression: Expression, scope: Scope, budget?: StepBudget): Value {
  return new ExpressionEvaluator(budget).run(expression, scope);
}

export function evaluateNumber(expression: Expression, scope: Scope, budget?: StepBudget): number {
  return new ExpressionEvaluator(budget).num(expression, scope);
}

export function formatNumber(n: number): string {
  const clean = Number(n.toFixed(9));
  return Object.is(clean, -0) ? '0' : String(clean);
}

export function formatValue(v: Value): string {
  if (typeof v === 'number') return formatNumber(v);
  if (typeof v === 'string') return v;
  return v.map(formatNumber).join(', ');
}

const PLACEHOLDER = /\{([^{}]*)\}/g;

export function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

export function interpolate(text: string, scope: Scope, budget?: StepBudget): string {
  return text.replace(PLACEHOLDER, (_, src: string) => formatValue(evaluate(parseExpression(src), scope, budget)));
}

const TEX_PLACEHOLDER = /#\{([^{}]*)\}/g;

export function texPlaceholders(tex: string): string[] {
  return [...tex.matchAll(TEX_PLACEHOLDER)].map((m) => m[1]);
}

export function interpolateTex(tex: string, scope: Scope, budget?: StepBudget): string {
  return tex.replace(TEX_PLACEHOLDER, (_, src: string) => formatValue(evaluate(parseExpression(src), scope, budget)));
}
