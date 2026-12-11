import katex from 'katex';
import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react';

import type {
  FieldAnswer,
  FieldShape,
  FigureAnswers,
  GridBox,
  KidField,
  KidScene,
  Primitive,
  PrimStyle,
  XY,
} from '../../../../shared/views/representations.ts';
import { Caption, Drawing, FieldInput, Figure, Layer, Placed, Stage } from './Representation.styled.tsx';

type Props = {
  scene: KidScene;
  answers?: FigureAnswers;
  onChange?: (id: string, value: FieldAnswer) => void;
  locked?: boolean;
  wrong?: readonly string[];
};

const INPUT_HEIGHT = 7;
const INPUT_TEXT = 4.2;
const RAD = Math.PI / 180;

const points = (ps: readonly XY[]) => ps.map((p) => `${p[0]},${p[1]}`).join(' ');
const strokeOf = (s: PrimStyle) => ({
  className: `${s.stroke} fill-${s.fill}`,
  strokeWidth: s.width,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...(s.dash ? { strokeDasharray: `${s.width * 4} ${s.width * 3}` } : {}),
});
const onCircle = (c: XY, r: number, deg: number): XY => [
  c[0] + r * Math.sin(deg * RAD),
  c[1] - r * Math.cos(deg * RAD),
];
const gridXY = (g: GridBox, [x, y]: XY): XY => [g.at[0] + x * g.cell, g.at[1] + (g.rows - y) * g.cell];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const snapTo = (n: number, step: number, origin = 0) => origin + Math.round((n - origin) / step) * step;
const tidy = (n: number) => Number(n.toFixed(9));
const percent = (n: number, of: number) => `${(n / of) * 100}%`;

type Box = { x: number; y: number; width: number; height: number; size: number };
function placed(size: XY, box: Box): React.CSSProperties {
  return {
    left: percent(box.x, size[0]),
    top: percent(box.y, size[1]),
    width: percent(box.width, size[0]),
    height: percent(box.height, size[1]),
    fontSize: `${(box.size / size[0]) * 100}cqw`,
  };
}

function formulaMarkup(tex: string): string {
  return katex.renderToString(tex, {
    output: 'mathml',
    throwOnError: false,
    trust: false,
    maxSize: 10,
    maxExpand: 200,
  });
}

function Prim({ p }: { p: Primitive }) {
  switch (p.kind) {
    case 'line':
      return <line x1={p.from[0]} y1={p.from[1]} x2={p.to[0]} y2={p.to[1]} {...strokeOf(p.style)} />;
    case 'poly':
      return p.closed ? (
        <polygon points={points(p.points)} {...strokeOf(p.style)} />
      ) : (
        <polyline points={points(p.points)} {...strokeOf(p.style)} />
      );
    case 'circle':
      return <circle cx={p.center[0]} cy={p.center[1]} r={p.r} {...strokeOf(p.style)} />;
    case 'text':
      return (
        <text
          x={p.at[0]}
          y={p.at[1]}
          fontSize={p.size}
          textAnchor={p.anchor}
          fontWeight={p.bold ? 700 : 400}
          className={`fill-${p.color}`}
        >
          {p.text}
        </text>
      );
    case 'formula':
      return null;
  }
}

function Formula({ p, size }: { p: Extract<Primitive, { kind: 'formula' }>; size: XY }) {
  const box = { x: p.at[0] - 40, y: p.at[1] - p.size * 1.4, width: 80, height: p.size * 2.8, size: p.size };
  return (
    <Placed
      aria-hidden="true"
      style={placed(size, box)}
      // Why: KaTeX builds MathML from a checked formula with trust off; Claude's text never becomes markup itself.
      dangerouslySetInnerHTML={{ __html: formulaMarkup(p.tex) }}
    />
  );
}

function svgPoint(svg: SVGSVGElement | null, e: PointerEvent): XY | null {
  const m = svg?.getScreenCTM();
  if (!svg || !m) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [p.x, p.y];
}

type FieldProps = {
  field: KidField;
  value: FieldAnswer | undefined;
  set: (v: FieldAnswer) => void;
  locked: boolean;
  wrong: boolean;
  svg: React.RefObject<SVGSVGElement | null>;
};

function stepKey(e: KeyboardEvent): number {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') return 1;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') return -1;
  return 0;
}

type InputProps = Omit<FieldProps, 'svg'> & { size: XY };

function InputField({ field, value, set, locked, wrong, size }: InputProps) {
  const shape = field.shape as Extract<FieldShape, { kind: 'input' }>;
  const showSolution = locked && field.solution !== undefined;
  const shown = showSolution ? String(field.solution) : String(value ?? '');
  const box = {
    x: shape.at[0] - shape.width / 2,
    y: shape.at[1] - INPUT_HEIGHT / 2,
    width: shape.width,
    height: INPUT_HEIGHT,
    size: INPUT_TEXT,
  };
  return (
    <Placed style={placed(size, box)}>
      <FieldInput
        value={shown}
        disabled={locked}
        aria-label={field.label}
        aria-invalid={wrong}
        data-solution={showSolution}
        autoComplete="off"
        spellCheck={false}
        inputMode={shape.input === 'word' ? 'text' : 'decimal'}
        onChange={(e) => set(e.target.value)}
      />
    </Placed>
  );
}

function PointOnLine({ field, value, set, locked, wrong, svg }: FieldProps) {
  const s = field.shape as Extract<FieldShape, { kind: 'point-line' }>;
  const at = (v: number): XY => {
    const t = (v - s.min) / (s.max - s.min);
    return [s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t];
  };
  const place = (e: PointerEvent) => {
    const p = svgPoint(svg.current, e);
    if (!p || locked) return;
    const dx = s.to[0] - s.from[0],
      dy = s.to[1] - s.from[1];
    const t = clamp(((p[0] - s.from[0]) * dx + (p[1] - s.from[1]) * dy) / (dx * dx + dy * dy), 0, 1);
    set(tidy(clamp(snapTo(s.min + t * (s.max - s.min), s.snap, s.min), s.min, s.max)));
  };
  const v = typeof value === 'number' ? value : undefined;
  const marker = (x: XY, cls: string) => (
    <g className={cls}>
      <polygon
        className={cls === 'field-solution' ? 'field-solution' : 'field-marker'}
        points={points([x, [x[0] - 1.6, x[1] - 3.2], [x[0] + 1.6, x[1] - 3.2]])}
      />
    </g>
  );
  return (
    <g
      tabIndex={locked ? -1 : 0}
      role="slider"
      aria-label={field.label}
      aria-valuemin={s.min}
      aria-valuemax={s.max}
      aria-valuenow={v}
      aria-invalid={wrong}
      className={wrong ? 'field-wrong' : undefined}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        place(e);
      }}
      onPointerMove={(e) => e.buttons && place(e)}
      onKeyDown={(e) => {
        const d = stepKey(e);
        if (!d || locked) return;
        e.preventDefault();
        set(tidy(clamp((v ?? s.min) + d * s.snap, s.min, s.max)));
      }}
    >
      <line
        className="field-hit"
        x1={s.from[0]}
        y1={s.from[1]}
        x2={s.to[0]}
        y2={s.to[1]}
        strokeWidth={8}
        stroke="transparent"
      />
      <rect
        className="focus-ring"
        x={Math.min(s.from[0], s.to[0]) - 2}
        y={Math.min(s.from[1], s.to[1]) - 5}
        width={Math.abs(s.to[0] - s.from[0]) + 4}
        height={Math.abs(s.to[1] - s.from[1]) + 8}
        rx={1.5}
      />
      {v !== undefined && marker(at(v), '')}
      {locked &&
        typeof field.solution === 'number' &&
        field.solution !== v &&
        marker(at(field.solution), 'field-solution')}
    </g>
  );
}

function PointOnGrid({ field, value, set, locked, wrong, svg }: FieldProps) {
  const s = field.shape as Extract<FieldShape, { kind: 'point-grid' }>;
  const g = s.grid;
  const v = Array.isArray(value) && value.length === 2 ? (value as unknown as XY) : undefined;
  const place = (e: PointerEvent) => {
    const p = svgPoint(svg.current, e);
    if (!p || locked) return;
    set([
      clamp(Math.round((p[0] - g.at[0]) / g.cell), 0, g.cols),
      clamp(g.rows - Math.round((p[1] - g.at[1]) / g.cell), 0, g.rows),
    ]);
  };
  const solution = locked && Array.isArray(field.solution) ? (field.solution as unknown as XY) : undefined;
  return (
    <g
      tabIndex={locked ? -1 : 0}
      role="application"
      aria-roledescription="Gitter"
      aria-label={`${field.label}${v ? `: Punkt bei (${v[0]}|${v[1]})` : ''}`}
      className={wrong ? 'field-wrong' : undefined}
      onPointerDown={place}
      onKeyDown={(e) => {
        const [x, y] = v ?? [0, 0];
        const moves: Record<string, XY> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, 1],
          ArrowDown: [0, -1],
        };
        const m = moves[e.key];
        if (!m || locked) return;
        e.preventDefault();
        set([clamp(x + m[0], 0, g.cols), clamp(y + m[1], 0, g.rows)]);
      }}
    >
      <rect
        className="field-hit"
        x={g.at[0] - 2}
        y={g.at[1] - 2}
        width={g.cols * g.cell + 4}
        height={g.rows * g.cell + 4}
      />
      <rect
        className="focus-ring"
        x={g.at[0] - 2}
        y={g.at[1] - 2}
        width={g.cols * g.cell + 4}
        height={g.rows * g.cell + 4}
        rx={1.5}
      />
      {v && <circle className="field-marker" cx={gridXY(g, v)[0]} cy={gridXY(g, v)[1]} r={1.6} />}
      {solution && (
        <circle className="field-solution" cx={gridXY(g, solution)[0]} cy={gridXY(g, solution)[1]} r={1.6} />
      )}
    </g>
  );
}

function Pointer({ field, value, set, locked, wrong, svg }: FieldProps) {
  const s = field.shape as Extract<FieldShape, { kind: 'pointer' }>;
  const v = typeof value === 'number' ? value : undefined;
  const turn = (e: PointerEvent) => {
    const p = svgPoint(svg.current, e);
    if (!p || locked) return;
    const deg = Math.atan2(p[0] - s.center[0], -(p[1] - s.center[1])) / RAD;
    set(tidy(((snapTo(deg, s.snap, s.start) % 360) + 360) % 360));
  };
  const hand = (deg: number, cls: string) => {
    const tip = onCircle(s.center, s.length, deg);
    return (
      <line
        className={cls}
        x1={s.center[0]}
        y1={s.center[1]}
        x2={tip[0]}
        y2={tip[1]}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
    );
  };
  return (
    <g
      tabIndex={locked ? -1 : 0}
      role="slider"
      aria-label={field.label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={v}
      aria-valuetext={v === undefined ? 'noch nicht gestellt' : `${v} Grad`}
      aria-invalid={wrong}
      className={wrong ? 'field-wrong' : undefined}
      onPointerDown={(e) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        turn(e);
      }}
      onPointerMove={(e) => e.buttons && turn(e)}
      onKeyDown={(e) => {
        const d = stepKey(e);
        if (!d || locked) return;
        e.preventDefault();
        set(tidy(((((v ?? s.start) + d * s.snap) % 360) + 360) % 360));
      }}
    >
      <circle className="field-hit" cx={s.center[0]} cy={s.center[1]} r={s.length + 3} />
      <circle className="focus-ring" cx={s.center[0]} cy={s.center[1]} r={s.length + 1.5} />
      {v !== undefined && hand(v, 'field-line')}
      {locked && typeof field.solution === 'number' && field.solution !== v && hand(field.solution, 'field-solution')}
    </g>
  );
}

function Regions({ field, value, set, locked, wrong }: FieldProps) {
  const s = field.shape as Extract<FieldShape, { kind: 'regions' }>;
  const chosen = new Set(Array.isArray(value) ? (value as number[]) : []);
  const solution = locked && Array.isArray(field.solution) ? new Set(field.solution as number[]) : null;
  const toggle = (i: number) => {
    if (locked) return;
    const next = new Set(chosen);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    set([...next].sort((a, b) => a - b));
  };
  return (
    <g role="group" aria-label={field.label} aria-invalid={wrong} className={wrong ? 'field-wrong' : undefined}>
      {s.shapes.map((shape, i) => (
        <g
          key={i}
          tabIndex={locked ? -1 : 0}
          role="checkbox"
          aria-checked={chosen.has(i)}
          aria-label={`Feld ${i + 1}`}
          onPointerDown={() => toggle(i)}
          onKeyDown={(e) => {
            if (e.key !== ' ' && e.key !== 'Enter') return;
            e.preventDefault();
            toggle(i);
          }}
        >
          <polygon
            className={`region${solution?.has(i) && !chosen.has(i) ? ' region-solution' : ''}`}
            aria-checked={chosen.has(i)}
            points={points(shape)}
          />
          <polygon className="focus-ring" points={points(shape)} />
        </g>
      ))}
    </g>
  );
}

function Segment({ field, value, set, locked, wrong, svg }: FieldProps) {
  const s = field.shape as Extract<FieldShape, { kind: 'segment' }>;
  const g = s.grid;
  const ends = Array.isArray(value) ? (value as XY[]) : [];
  const [cursor, setCursor] = useState<XY | null>(null);
  const add = (p: XY) => {
    if (locked) return;
    set(ends.length === 1 ? [ends[0], p] : [p]);
  };
  const solution =
    locked && Array.isArray(field.solution) && field.solution.length === 2 ? (field.solution as XY[]) : null;
  const dots: XY[] = [];
  for (let x = 0; x <= g.cols; x++) for (let y = 0; y <= g.rows; y++) dots.push([x, y]);
  return (
    <g
      tabIndex={locked ? -1 : 0}
      role="application"
      aria-roledescription="Gitter"
      aria-label={`${field.label}. Pfeiltasten bewegen, Enter setzt einen Endpunkt.`}
      aria-invalid={wrong}
      className={wrong ? 'field-wrong' : undefined}
      onPointerDown={(e) => {
        const p = svgPoint(svg.current, e);
        if (p)
          add([
            clamp(Math.round((p[0] - g.at[0]) / g.cell), 0, g.cols),
            clamp(g.rows - Math.round((p[1] - g.at[1]) / g.cell), 0, g.rows),
          ]);
      }}
      onKeyDown={(e) => {
        const moves: Record<string, XY> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, 1],
          ArrowDown: [0, -1],
        };
        const m = moves[e.key];
        const at = cursor ?? [0, 0];
        if (m) {
          e.preventDefault();
          setCursor([clamp(at[0] + m[0], 0, g.cols), clamp(at[1] + m[1], 0, g.rows)]);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          add(at);
        }
      }}
    >
      <rect
        className="field-hit"
        x={g.at[0] - 2}
        y={g.at[1] - 2}
        width={g.cols * g.cell + 4}
        height={g.rows * g.cell + 4}
      />
      <rect
        className="focus-ring"
        x={g.at[0] - 2}
        y={g.at[1] - 2}
        width={g.cols * g.cell + 4}
        height={g.rows * g.cell + 4}
        rx={1.5}
      />
      {dots.map((d) => (
        <circle key={`${d[0]}-${d[1]}`} className="grid-dot" cx={gridXY(g, d)[0]} cy={gridXY(g, d)[1]} r={0.5} />
      ))}
      {solution && (
        <line
          className="field-solution"
          x1={gridXY(g, solution[0])[0]}
          y1={gridXY(g, solution[0])[1]}
          x2={gridXY(g, solution[1])[0]}
          y2={gridXY(g, solution[1])[1]}
          strokeWidth={0.8}
        />
      )}
      {ends.length === 2 && (
        <line
          className="field-line"
          x1={gridXY(g, ends[0])[0]}
          y1={gridXY(g, ends[0])[1]}
          x2={gridXY(g, ends[1])[0]}
          y2={gridXY(g, ends[1])[1]}
          strokeWidth={0.8}
        />
      )}
      {ends.map((p, i) => (
        <circle key={i} className="field-marker" cx={gridXY(g, p)[0]} cy={gridXY(g, p)[1]} r={1.3} />
      ))}
      {cursor && !locked && (
        <circle className="focus-ring" cx={gridXY(g, cursor)[0]} cy={gridXY(g, cursor)[1]} r={2.2} />
      )}
    </g>
  );
}

const FIELDS: Record<Exclude<FieldShape['kind'], 'input'>, (props: FieldProps) => React.ReactElement> = {
  'point-line': PointOnLine,
  'point-grid': PointOnGrid,
  pointer: Pointer,
  regions: Regions,
  segment: Segment,
};

export function Representation({ scene, answers = {}, onChange, locked = false, wrong = [] }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const titleId = useId();
  const [w, h] = scene.size;
  return (
    <Figure style={{ maxWidth: `min(var(--graphic-max), ${w}mm)` }}>
      <Stage>
        <Drawing ref={svg} viewBox={`0 0 ${w} ${h}`} role="group" aria-labelledby={titleId}>
          <title id={titleId}>{scene.alt}</title>
          <g aria-hidden="true">
            {scene.items.map((p, i) => (
              <Prim key={i} p={p} />
            ))}
          </g>
          {scene.fields.map((f) => {
            if (f.shape.kind === 'input') return null;
            const Field = FIELDS[f.shape.kind];
            return (
              <Field
                key={f.id}
                field={f}
                value={answers[f.id]}
                set={(v) => onChange?.(f.id, v)}
                locked={locked}
                wrong={wrong.includes(f.id)}
                svg={svg}
              />
            );
          })}
        </Drawing>
        <Layer>
          {scene.items.map((p, i) => (p.kind === 'formula' ? <Formula key={i} p={p} size={scene.size} /> : null))}
          {scene.fields.map((f) =>
            f.shape.kind === 'input' ? (
              <InputField
                key={f.id}
                field={f}
                value={answers[f.id]}
                set={(v) => onChange?.(f.id, v)}
                locked={locked}
                wrong={wrong.includes(f.id)}
                size={scene.size}
              />
            ) : null,
          )}
        </Layer>
      </Stage>
      {locked && scene.fields.some((f) => f.text) && (
        <Caption>
          {scene.fields
            .map((f) => f.text)
            .filter(Boolean)
            .join(' · ')}
        </Caption>
      )}
    </Figure>
  );
}
