import { formatNumber } from './expression.ts';
import { RepresentationError } from './RepresentationError.ts';
import type { Expected, PrimStyle, XY } from './types.ts';

export const SCENE_LIMITS = { primitives: 4000, fields: 60, loop: 200, iterations: 5000 } as const;

export const DEFAULT_STYLE: PrimStyle = { stroke: 'ink', fill: 'none', width: 0.35, dash: false };
export const ARC_STEPS = 32;
export const MAX_SWEEP = 720;
export const FIELD_ID = /^[\w-]{1,40}$/;

export type Matrix = readonly [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
export const RAD = Math.PI / 180;

export const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const translate = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
export const rotate = (deg: number): Matrix => {
  const c = Math.cos(deg * RAD),
    s = Math.sin(deg * RAD);
  return [c, s, -s, c, 0, 0];
};
export const scaleBy = (k: number): Matrix => [k, 0, 0, k, 0, 0];
export const apply = (m: Matrix, [x, y]: XY): XY => [
  round(m[0] * x + m[2] * y + m[4]),
  round(m[1] * x + m[3] * y + m[5]),
];
export const factor = (m: Matrix) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
export const round = (n: number) => Math.round(n * 1e4) / 1e4;

export function onCircle(center: XY, r: number, deg: number): XY {
  return [center[0] + r * Math.sin(deg * RAD), center[1] - r * Math.cos(deg * RAD)];
}

export function sample(c: XY, r: number, a0: number, a1: number): XY[] {
  if (r <= 0) throw new RepresentationError('An arc needs a radius above 0.');
  if (Math.abs(a1 - a0) > MAX_SWEEP) throw new RepresentationError(`An arc turns at most ${MAX_SWEEP} degrees.`);
  const steps = Math.max(4, Math.ceil((ARC_STEPS * Math.abs(a1 - a0)) / 360));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = onCircle(c, r, a0 + ((a1 - a0) * i) / steps);
    return [round(p[0]), round(p[1])] as XY;
  });
}

export const degrees = (d: number) => ((d % 360) + 360) % 360;

export function reachable(offset: number, snap: number, tolerance: number): boolean {
  const steps = offset / snap;
  return Math.abs(steps - Math.round(steps)) * snap <= Math.max(tolerance, 1e-6 * snap);
}

export const coords = ([x, y]: XY) => `(${formatNumber(x)}|${formatNumber(y)})`;

const MAX_DENOMINATOR = 1000;

export function fractionText(value: number): string {
  for (let d = 1; d <= MAX_DENOMINATOR; d++) {
    const n = Math.round(value * d);
    if (Math.abs(n / d - value) < 1e-9) return d === 1 ? formatNumber(n) : `${n}/${d}`;
  }
  return formatNumber(value);
}

export function solutionText(label: string, e: Expected): string {
  switch (e.kind) {
    case 'fraction':
      return `${label} = ${fractionText(e.value)}`;
    case 'number':
    case 'point-line':
      return `${label} = ${formatNumber(e.value)}`;
    case 'word':
      return `${label} = ${e.values[0]}`;
    case 'point-grid':
      return `${label} = ${coords(e.value)}`;
    case 'pointer':
      return `${label}: ${formatNumber(e.value)}°`;
    case 'regions-ids':
      return `${label}: Felder ${e.ids.map((i) => i + 1).join(', ')}`;
    case 'regions-count':
      return `${label}: ${e.count} Felder`;
    case 'segment-ends':
      return `${label}: ${coords(e.from)} bis ${coords(e.to)}`;
    case 'segment-length':
      return `${label}: Länge ${formatNumber(e.length)}`;
  }
}
