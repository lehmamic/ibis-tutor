// Why any: a template comes from Claude as untrusted JSON; it is rebuilt here field by field from known keys only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { parseExpression, texPlaceholders } from './expression.ts';
import { RepresentationError } from './RepresentationError.ts';

export const TEMPLATE_LIMITS = {
  name: 60,
  text: 400,
  tex: 300,
  blocks: 300,
  depth: 4,
  answers: 30,
  params: 20,
  lets: 30,
  list: 30,
  points: 60,
  options: 20,
  size: { min: 10, max: 400 },
} as const;

export type FieldKind =
  | 'num'
  | 'point'
  | 'points'
  | 'text'
  | 'tex'
  | 'expr'
  | 'bool'
  | 'repeat'
  | 'color'
  | 'heads'
  | 'side'
  | 'anchor'
  | 'labels'
  | 'items'
  | 'grid'
  | 'line'
  | 'shapes'
  | 'inputKind'
  | 'regionAnswer'
  | 'segmentAnswer'
  | 'answerPoint';

export type Spec = { required: readonly string[]; optional: readonly string[] };

const STYLE = ['stroke', 'fill', 'width', 'dash'];
export const COMMON = ['if', 'repeat'];

export const DRAW: Record<string, Spec> = {
  line: { required: ['from', 'to'], optional: ['heads', ...STYLE] },
  arrow: { required: ['from', 'to'], optional: ['heads', ...STYLE] },
  ticks: { required: ['from', 'to', 'count', 'length'], optional: ['side', 'skip', 'labels', ...STYLE] },
  circle: { required: ['center', 'r'], optional: STYLE },
  arc: { required: [], optional: ['center', 'r', 'start', 'end', 'from', 'to', 'bend', 'heads', ...STYLE] },
  rect: { required: ['at', 'size'], optional: STYLE },
  polygon: { required: ['points'], optional: ['open', ...STYLE] },
  grid: { required: ['at', 'cols', 'rows', 'cell'], optional: ['axes', ...STYLE] },
  text: { required: ['at', 'text'], optional: ['size', 'anchor', 'bold', 'color'] },
  formula: { required: ['at', 'tex'], optional: ['size'] },
  group: { required: ['items'], optional: ['at', 'rotate', 'scale'] },
};

export const ANSWERS: Record<string, Spec> = {
  input: { required: ['at', 'kind', 'answer'], optional: ['width'] },
  point: { required: ['answer'], optional: ['line', 'grid', 'snap'] },
  pointer: { required: ['center', 'length', 'snap', 'answer'], optional: ['tolerance', 'start'] },
  regions: { required: ['shapes', 'answer'], optional: [] },
  segment: { required: ['grid', 'answer'], optional: [] },
};

const KIND: Record<string, FieldKind> = {
  from: 'point',
  to: 'point',
  center: 'point',
  at: 'point',
  points: 'points',
  count: 'num',
  length: 'num',
  r: 'num',
  start: 'num',
  end: 'num',
  bend: 'num',
  cols: 'num',
  rows: 'num',
  cell: 'num',
  rotate: 'num',
  scale: 'num',
  width: 'num',
  snap: 'num',
  tolerance: 'num',
  text: 'text',
  tex: 'tex',
  skip: 'expr',
  if: 'expr',
  open: 'bool',
  dash: 'bool',
  axes: 'bool',
  bold: 'bool',
  repeat: 'repeat',
  stroke: 'color',
  fill: 'color',
  color: 'color',
  heads: 'heads',
  side: 'side',
  anchor: 'anchor',
  labels: 'labels',
  items: 'items',
  grid: 'grid',
  line: 'line',
  shapes: 'shapes',
};

export const kindOf = (type: string, key: string): FieldKind => {
  if (key === 'size') return type === 'rect' ? 'point' : 'num';
  if (key === 'kind') return 'inputKind';
  return KIND[key] ?? 'num';
};

const COLORS = ['ink', 'muted', 'accent', 'mark', 'paper', 'soft', 'none'];
export const ENUMS: Partial<Record<FieldKind, readonly string[]>> = {
  color: COLORS,
  heads: ['start', 'end', 'both'],
  side: ['both', 'left', 'right'],
  anchor: ['start', 'middle', 'end'],
  inputKind: ['number', 'fraction', 'word'],
};

const NAME = /^[A-Za-z_]\w{0,30}$/;

export const isObject = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
export const isArcByCenter = (b: any) =>
  b.center !== undefined && b.r !== undefined && b.start !== undefined && b.end !== undefined;
export const isArcByEnds = (b: any) => b.from !== undefined && b.to !== undefined && b.bend !== undefined;

export function checkName(name: string): string {
  if (!NAME.test(name) || ['pi', 'sum'].includes(name)) throw new RepresentationError(`"${name}" is not a valid name.`);
  return name;
}

export function str(v: unknown, where: string, max: number): string {
  if (typeof v !== 'string') throw new RepresentationError(`${where} must be a text.`);
  if (v.length > max) throw new RepresentationError(`${where} is longer than ${max} characters.`);
  return v;
}

export function finite(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new RepresentationError(`${where} must be a number.`);
  return v;
}

export function expr(v: unknown, where: string): string {
  const s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string') throw new RepresentationError(`${where} must be an expression.`);
  try {
    parseExpression(s);
  } catch (e) {
    throw new RepresentationError(`${where}: ${(e as Error).message}`);
  }
  return s;
}

export function num(v: unknown, where: string): number | string {
  return typeof v === 'number' ? finite(v, where) : expr(v, where);
}

export function point(v: unknown, where: string): readonly [number | string, number | string] {
  if (!Array.isArray(v) || v.length !== 2) throw new RepresentationError(`${where} must be [x, y].`);
  return [num(v[0], `${where}[0]`), num(v[1], `${where}[1]`)];
}

export function tex(v: unknown, where: string): string {
  const s = str(v, where, TEMPLATE_LIMITS.tex);
  if (/\\(href|url|html\w*|includegraphics|class|id|data|style)\b/i.test(s))
    throw new RepresentationError(`${where}: this formula command is not allowed.`);
  for (const p of texPlaceholders(s)) expr(p, `${where} #{${p}}`);
  return s;
}
