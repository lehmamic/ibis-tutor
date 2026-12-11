import {
  evaluate,
  evaluateNumber,
  ExpressionError,
  formatNumber,
  interpolate,
  interpolateTex,
  parseExpression,
  type Scope,
  type StepBudget,
} from './expression.ts';
import {
  apply,
  DEFAULT_STYLE,
  degrees,
  factor,
  FIELD_ID,
  IDENTITY,
  type Matrix,
  multiply,
  RAD,
  reachable,
  rotate,
  round,
  sample,
  scaleBy,
  SCENE_LIMITS,
  solutionText,
  translate,
} from './geometry.ts';
import { RepresentationError } from './RepresentationError.ts';
import type {
  AnswerBlock,
  Color,
  DrawBlock,
  Expected,
  Field,
  FieldShape,
  GridArea,
  GridBox,
  Heads,
  Loop,
  Num,
  ParamValues,
  Point,
  Primitive,
  PrimStyle,
  Repeat,
  RepresentationTemplate,
  Scene,
  Shape,
  Style,
  XY,
} from './types.ts';

export class SceneResolver {
  private readonly items: Primitive[] = [];
  private readonly fields: Field[] = [];
  private iterations = 0;
  private readonly budget: StepBudget = { steps: 0 };

  scene(template: RepresentationTemplate, values: ParamValues): Scene {
    const scope = this.scope(template, values);
    this.blocks(template.draw, scope, IDENTITY, 'draw');
    (template.answers ?? []).forEach((a, i) => this.answer(a, scope, `answers[${i}]`));
    const ids = new Set<string>();
    for (const f of this.fields) {
      if (!FIELD_ID.test(f.id))
        throw new RepresentationError(`Answer id "${f.id}" may only use letters, digits, - and _.`);
      if (ids.has(f.id)) throw new RepresentationError(`Answer id "${f.id}" is used twice.`);
      ids.add(f.id);
    }
    return {
      size: [template.size[0], template.size[1]],
      alt: this.text(template.alt, scope, 'alt'),
      items: this.items,
      fields: this.fields,
    };
  }

  private scope(template: RepresentationTemplate, values: ParamValues): Scope {
    const scope: Record<string, number | string | readonly number[]> = { ...values };
    for (const [name, src] of Object.entries(template.let ?? {}))
      scope[name] = this.guard(`let.${name}`, () => evaluate(parseExpression(src), scope, this.budget));
    return scope;
  }

  private guard<T>(at: string, run: () => T): T {
    try {
      return run();
    } catch (e) {
      if (e instanceof ExpressionError) throw new RepresentationError(`${at}: ${e.message}`);
      throw e;
    }
  }

  private num(v: Num, scope: Scope, at: string): number {
    if (typeof v === 'number') return v;
    return this.guard(at, () => evaluateNumber(parseExpression(v), scope, this.budget));
  }

  private point(p: Point, scope: Scope, at: string): XY {
    return [this.num(p[0], scope, `${at}[0]`), this.num(p[1], scope, `${at}[1]`)];
  }

  private truth(src: string | undefined, scope: Scope, at: string): boolean {
    return src === undefined || this.num(src, scope, at) !== 0;
  }

  private tex(src: string, scope: Scope, at: string): string {
    const tex = this.guard(at, () => interpolateTex(src, scope, this.budget));
    if (/[<>]/.test(tex)) throw new RepresentationError(`${at}: formulas may not contain < or >; use \\lt and \\gt.`);
    return tex;
  }

  private text(src: string, scope: Scope, at: string): string {
    const text = this.guard(at, () => interpolate(src, scope, this.budget));
    if (/[<>]/.test(text)) throw new RepresentationError(`${at}: texts may not contain < or >.`);
    return text;
  }

  private push(p: Primitive): void {
    if (this.items.length >= SCENE_LIMITS.primitives) throw new RepresentationError('The drawing has too many parts.');
    this.items.push(p);
  }

  private loops(repeat: Repeat | undefined, scope: Scope, at: string, each: (scope: Scope, m: Matrix) => void): void {
    const loops: readonly Loop[] = repeat === undefined ? [] : Array.isArray(repeat) ? repeat : [repeat as Loop];
    const run = (i: number, inner: Scope, m: Matrix): void => {
      if (i === loops.length) {
        if (++this.iterations > SCENE_LIMITS.iterations) throw new RepresentationError(`${at}: too many repeats.`);
        each(inner, m);
        return;
      }
      const loop = loops[i];
      const count = Math.round(this.num(loop.count, inner, `${at}.repeat.count`));
      if (count < 0 || count > SCENE_LIMITS.loop)
        throw new RepresentationError(`${at}.repeat.count must be 0 to ${SCENE_LIMITS.loop}.`);
      const name = loop.as ?? 'k';
      for (let k = 0; k < count; k++) {
        const s = { ...inner, [name]: k };
        const step = loop.step ? this.point(loop.step, s, `${at}.repeat.step`) : ([0, 0] as XY);
        const turn = loop.rotate === undefined ? 0 : this.num(loop.rotate, s, `${at}.repeat.rotate`);
        run(i + 1, s, multiply(m, multiply(translate(step[0] * k, step[1] * k), rotate(turn * k))));
      }
    };
    run(0, scope, IDENTITY);
  }

  private blocks(blocks: readonly DrawBlock[], scope: Scope, m: Matrix, at: string): void {
    blocks.forEach((b, i) => {
      const where = `${at}[${i}]`;
      this.loops(b.repeat, scope, where, (s, loop) => {
        if (!this.truth(b.if, s, `${where}.if`)) return;
        this.block(b, s, multiply(m, loop), where);
      });
    });
  }

  private style(b: Style, scope: Scope, m: Matrix, at: string, fill: Color = 'none'): PrimStyle {
    return {
      stroke: b.stroke ?? DEFAULT_STYLE.stroke,
      fill: b.fill ?? fill,
      width: round((b.width === undefined ? DEFAULT_STYLE.width : this.num(b.width, scope, `${at}.width`)) * factor(m)),
      dash: b.dash ?? false,
    };
  }

  private block(b: DrawBlock, scope: Scope, m: Matrix, at: string): void {
    switch (b.type) {
      case 'line':
      case 'arrow': {
        const from = apply(m, this.point(b.from, scope, `${at}.from`)),
          to = apply(m, this.point(b.to, scope, `${at}.to`));
        const style = this.style(b, scope, m, at);
        this.push({ kind: 'line', from, to, style });
        this.heads([from, to], b.heads ?? (b.type === 'arrow' ? 'end' : undefined), style);
        return;
      }
      case 'ticks':
        return this.ticks(b, scope, m, at);
      case 'circle':
        this.push({
          kind: 'circle',
          center: apply(m, this.point(b.center, scope, `${at}.center`)),
          r: round(this.num(b.r, scope, `${at}.r`) * factor(m)),
          style: this.style(b, scope, m, at),
        });
        return;
      case 'arc': {
        const local = 'center' in b ? this.arcByCenter(b, scope, at) : this.arcByEnds(b, scope, at);
        const points = local.map((p) => apply(m, p));
        const style = this.style(b, scope, m, at);
        this.push({ kind: 'poly', points, closed: false, style });
        this.heads(points, b.heads, style);
        return;
      }
      case 'rect': {
        const [x, y] = this.point(b.at, scope, `${at}.at`),
          [w, h] = this.point(b.size, scope, `${at}.size`);
        const corners: XY[] = [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ];
        this.push({
          kind: 'poly',
          points: corners.map((p) => apply(m, p)),
          closed: true,
          style: this.style(b, scope, m, at),
        });
        return;
      }
      case 'polygon':
        this.push({
          kind: 'poly',
          points: b.points.map((p, i) => apply(m, this.point(p, scope, `${at}.points[${i}]`))),
          closed: !b.open,
          style: this.style(b, scope, m, at),
        });
        return;
      case 'grid':
        return this.grid(b, scope, m, at);
      case 'text':
        this.push({
          kind: 'text',
          at: apply(m, this.point(b.at, scope, `${at}.at`)),
          text: this.text(b.text, scope, `${at}.text`),
          size: round((b.size === undefined ? 4 : this.num(b.size, scope, `${at}.size`)) * factor(m)),
          anchor: b.anchor ?? 'middle',
          bold: b.bold ?? false,
          color: b.color ?? 'ink',
        });
        return;
      case 'formula':
        this.push({
          kind: 'formula',
          at: apply(m, this.point(b.at, scope, `${at}.at`)),
          tex: this.tex(b.tex, scope, `${at}.tex`),
          size: round((b.size === undefined ? 4 : this.num(b.size, scope, `${at}.size`)) * factor(m)),
        });
        return;
      case 'group': {
        const [x, y] = b.at ? this.point(b.at, scope, `${at}.at`) : [0, 0];
        const turn = b.rotate === undefined ? 0 : this.num(b.rotate, scope, `${at}.rotate`);
        const k = b.scale === undefined ? 1 : this.num(b.scale, scope, `${at}.scale`);
        if (k <= 0 || k > 10) throw new RepresentationError(`${at}.scale must be above 0 and at most 10.`);
        this.blocks(
          b.items,
          scope,
          multiply(m, multiply(translate(x, y), multiply(rotate(turn), scaleBy(k)))),
          `${at}.items`,
        );
        return;
      }
    }
  }

  private ticks(b: Extract<DrawBlock, { type: 'ticks' }>, scope: Scope, m: Matrix, at: string): void {
    const from = this.point(b.from, scope, `${at}.from`),
      to = this.point(b.to, scope, `${at}.to`);
    const n = Math.round(this.num(b.count, scope, `${at}.count`));
    if (n < 1 || n > 1000) throw new RepresentationError(`${at}.count must be 1 to 1000 spaces.`);
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      len = Math.hypot(dx, dy);
    if (!len) throw new RepresentationError(`${at}: from and to are the same point.`);
    const normal: XY = [dy / len, -dx / len];
    const style = this.style(b, scope, m, at);
    for (let i = 0; i <= n; i++) {
      if (++this.iterations > SCENE_LIMITS.iterations) throw new RepresentationError(`${at}: too many ticks.`);
      const s = { ...scope, i, n };
      if (b.skip !== undefined && this.num(b.skip, s, `${at}.skip`) !== 0) continue;
      const p: XY = [from[0] + (dx * i) / n, from[1] + (dy * i) / n];
      const l = this.num(b.length, s, `${at}.length`);
      const up = b.side === 'right' ? 0 : b.side === 'left' ? l : l / 2;
      const down = l - up;
      this.push({
        kind: 'line',
        from: apply(m, [p[0] + normal[0] * up, p[1] + normal[1] * up]),
        to: apply(m, [p[0] - normal[0] * down, p[1] - normal[1] * down]),
        style,
      });
      const labels = b.labels;
      if (!labels || !this.truth(labels.if, s, `${at}.labels.if`)) continue;
      const [ox, oy] = labels.offset ? this.point(labels.offset, s, `${at}.labels.offset`) : [0, 6];
      this.push({
        kind: 'text',
        at: apply(m, [p[0] + ox, p[1] + oy]),
        text: this.text(labels.text, s, `${at}.labels.text`),
        size: round((labels.size === undefined ? 3.5 : this.num(labels.size, s, `${at}.labels.size`)) * factor(m)),
        anchor: 'middle',
        bold: false,
        color: 'ink',
      });
    }
  }

  private arcByCenter(b: { center: Point; r: Num; start: Num; end: Num }, scope: Scope, at: string): XY[] {
    const c = this.point(b.center, scope, `${at}.center`);
    const r = this.num(b.r, scope, `${at}.r`),
      a0 = this.num(b.start, scope, `${at}.start`),
      a1 = this.num(b.end, scope, `${at}.end`);
    return sample(c, r, a0, a1);
  }

  private arcByEnds(b: { from: Point; to: Point; bend: Num }, scope: Scope, at: string): XY[] {
    const from = this.point(b.from, scope, `${at}.from`),
      to = this.point(b.to, scope, `${at}.to`);
    const h = this.num(b.bend, scope, `${at}.bend`);
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      l = Math.hypot(dx, dy);
    if (!l) throw new RepresentationError(`${at}: from and to are the same point.`);
    if (!h) return [from, to];
    const normal: XY = [dy / l, -dx / l];
    const mid: XY = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const r = (l * l) / 4 / (2 * Math.abs(h)) + Math.abs(h) / 2;
    const sign = Math.sign(h);
    const center: XY = [mid[0] - normal[0] * sign * (r - Math.abs(h)), mid[1] - normal[1] * sign * (r - Math.abs(h))];
    const angle = (p: XY) => Math.atan2(p[0] - center[0], -(p[1] - center[1])) / RAD;
    const apex: XY = [mid[0] + normal[0] * h, mid[1] + normal[1] * h];
    const a0 = angle(from);
    let sweep = (((angle(to) - a0) % 360) + 360) % 360;
    const apexSweep = (((angle(apex) - a0) % 360) + 360) % 360;
    if (apexSweep > sweep) sweep -= 360;
    return sample(center, r, a0, a0 + sweep);
  }

  private heads(points: readonly XY[], heads: Heads | undefined, style: PrimStyle): void {
    if (!heads || points.length < 2) return;
    const head = (tip: XY, back: XY) => {
      const dx = tip[0] - back[0],
        dy = tip[1] - back[1],
        l = Math.hypot(dx, dy) || 1;
      const size = 0.9 + style.width * 2.5;
      const ux = dx / l,
        uy = dy / l;
      const base: XY = [tip[0] - ux * size * 1.6, tip[1] - uy * size * 1.6];
      this.push({
        kind: 'poly',
        points: [
          tip,
          [round(base[0] - uy * size * 0.7), round(base[1] + ux * size * 0.7)],
          [round(base[0] + uy * size * 0.7), round(base[1] - ux * size * 0.7)],
        ],
        closed: true,
        style: { ...style, fill: style.stroke, dash: false },
      });
    };
    if (heads !== 'start') head(points[points.length - 1], points[points.length - 2]);
    if (heads !== 'end') head(points[0], points[1]);
  }

  private grid(b: Extract<DrawBlock, { type: 'grid' }>, scope: Scope, m: Matrix, at: string): void {
    const box = this.gridBox(b, scope, at);
    const style = { ...this.style(b, scope, m, at), ...(b.stroke ? {} : { stroke: 'muted' as Color }) };
    const [x, y] = box.at;
    const w = box.cols * box.cell,
      h = box.rows * box.cell;
    for (let c = 0; c <= box.cols; c++)
      this.push({
        kind: 'line',
        from: apply(m, [x + c * box.cell, y]),
        to: apply(m, [x + c * box.cell, y + h]),
        style,
      });
    for (let r = 0; r <= box.rows; r++)
      this.push({
        kind: 'line',
        from: apply(m, [x, y + r * box.cell]),
        to: apply(m, [x + w, y + r * box.cell]),
        style,
      });
    if (!b.axes) return;
    const axis: PrimStyle = { ...DEFAULT_STYLE, width: round(0.4 * factor(m)) };
    const xAxis: XY[] = [apply(m, [x, y + h]), apply(m, [x + w + 4, y + h])];
    const yAxis: XY[] = [apply(m, [x, y + h]), apply(m, [x, y - 4])];
    this.push({ kind: 'line', from: xAxis[0], to: xAxis[1], style: axis });
    this.heads(xAxis, 'end', axis);
    this.push({ kind: 'line', from: yAxis[0], to: yAxis[1], style: axis });
    this.heads(yAxis, 'end', axis);
    const label = (p: XY, text: string, anchor: 'middle' | 'end') =>
      this.push({ kind: 'text', at: apply(m, p), text, size: round(3 * factor(m)), anchor, bold: false, color: 'ink' });
    for (let c = 0; c <= box.cols; c++) label([x + c * box.cell, y + h + 4.5], String(c), 'middle');
    for (let r = 1; r <= box.rows; r++) label([x - 1.5, y + h - r * box.cell + 1], String(r), 'end');
  }

  private gridBox(g: GridArea, scope: Scope, at: string): GridBox {
    const cols = Math.round(this.num(g.cols, scope, `${at}.cols`)),
      rows = Math.round(this.num(g.rows, scope, `${at}.rows`)),
      cell = this.num(g.cell, scope, `${at}.cell`);
    if (cols < 1 || rows < 1 || cols > 60 || rows > 60)
      throw new RepresentationError(`${at}: 1 to 60 columns and rows.`);
    if (cell <= 0) throw new RepresentationError(`${at}.cell must be above 0.`);
    return { at: this.point(g.at, scope, `${at}.at`), cols, rows, cell };
  }

  private answer(a: AnswerBlock, scope: Scope, at: string): void {
    this.loops(a.repeat, scope, at, (s, m) => {
      if (!this.truth(a.if, s, `${at}.if`)) return;
      if (this.fields.length >= SCENE_LIMITS.fields) throw new RepresentationError('Too many answer fields.');
      const id = this.text(a.id, s, `${at}.id`);
      const label = a.label === undefined ? id : this.text(a.label, s, `${at}.label`);
      const { shape, expected } = this.field(a, s, m, at);
      const solution =
        a.solution === undefined ? solutionText(label, expected) : this.text(a.solution, s, `${at}.solution`);
      this.fields.push({ id, label, shape, expected, solution });
    });
  }

  private field(a: AnswerBlock, s: Scope, m: Matrix, at: string): { shape: FieldShape; expected: Expected } {
    const where = `${at}.answer`;
    switch (a.type) {
      case 'input': {
        const shape: FieldShape = {
          kind: 'input',
          at: apply(m, this.point(a.at, s, `${at}.at`)),
          width: a.width === undefined ? 14 : this.num(a.width, s, `${at}.width`),
          input: a.kind,
        };
        if (a.kind === 'word') {
          const values = this.text(a.answer, s, where)
            .split('|')
            .map((w) => w.trim())
            .filter(Boolean);
          if (!values.length) throw new RepresentationError(`${where}: a word answer is empty.`);
          return { shape, expected: { kind: 'word', values } };
        }
        return { shape, expected: { kind: a.kind, value: this.num(a.answer, s, where) } };
      }
      case 'point':
        return 'line' in a ? this.pointOnLine(a, s, m, at) : this.pointOnGrid(a, s, m, at);
      case 'pointer': {
        const snap = this.num(a.snap, s, `${at}.snap`);
        const start = a.start === undefined ? 0 : this.num(a.start, s, `${at}.start`);
        const value = degrees(this.num(a.answer, s, where));
        const tolerance = a.tolerance === undefined ? 0 : Math.abs(this.num(a.tolerance, s, `${at}.tolerance`));
        if (snap <= 0 || snap > 180)
          throw new RepresentationError(`${at}.snap must be above 0 and at most 180 degrees.`);
        if (!reachable(value - start, snap, tolerance))
          throw new RepresentationError(
            `${where}: the pointer cannot reach ${formatNumber(value)} degrees with snap ${snap}.`,
          );
        return {
          shape: {
            kind: 'pointer',
            center: apply(m, this.point(a.center, s, `${at}.center`)),
            length: this.num(a.length, s, `${at}.length`),
            snap,
            start: degrees(start),
          },
          expected: { kind: 'pointer', value, tolerance },
        };
      }
      case 'regions':
        return this.regions(a, s, m, at);
      case 'segment':
        return this.segment(a, s, m, at);
    }
  }

  private pointOnLine(
    a: Extract<AnswerBlock, { type: 'point'; line: unknown }>,
    s: Scope,
    m: Matrix,
    at: string,
  ): { shape: FieldShape; expected: Expected } {
    const min = this.num(a.line.min, s, `${at}.line.min`),
      max = this.num(a.line.max, s, `${at}.line.max`),
      snap = this.num(a.snap, s, `${at}.snap`),
      value = this.num(a.answer, s, `${at}.answer`);
    if (max <= min) throw new RepresentationError(`${at}.line: max must be bigger than min.`);
    if (snap <= 0 || (max - min) / snap > 1000) throw new RepresentationError(`${at}.snap is too small.`);
    if (value < min - 1e-9 || value > max + 1e-9 || !reachable(value - min, snap, 0))
      throw new RepresentationError(`${at}.answer: ${formatNumber(value)} is not a snap point of the line.`);
    return {
      shape: {
        kind: 'point-line',
        from: apply(m, this.point(a.line.from, s, `${at}.line.from`)),
        to: apply(m, this.point(a.line.to, s, `${at}.line.to`)),
        min,
        max,
        snap,
      },
      expected: { kind: 'point-line', value },
    };
  }

  private pointOnGrid(
    a: Extract<AnswerBlock, { type: 'point'; grid: unknown }>,
    s: Scope,
    m: Matrix,
    at: string,
  ): { shape: FieldShape; expected: Expected } {
    const grid = this.gridBox(a.grid, s, `${at}.grid`);
    const value = this.gridPoint(a.answer, grid, s, `${at}.answer`);
    return {
      shape: { kind: 'point-grid', grid: { ...grid, at: apply(m, grid.at) } },
      expected: { kind: 'point-grid', value },
    };
  }

  private gridPoint(p: Point, grid: GridBox, s: Scope, at: string): XY {
    const [x, y] = this.point(p, s, at);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > grid.cols || y > grid.rows)
      throw new RepresentationError(`${at} must be a grid point from (0|0) to (${grid.cols}|${grid.rows}).`);
    return [x, y];
  }

  private regions(
    a: Extract<AnswerBlock, { type: 'regions' }>,
    s: Scope,
    m: Matrix,
    at: string,
  ): { shape: FieldShape; expected: Expected } {
    const shapes: XY[][] = [];
    a.shapes.forEach((shape, i) => {
      const where = `${at}.shapes[${i}]`;
      this.loops(shape.repeat, s, where, (inner, loop) => {
        if (!this.truth(shape.if, inner, `${where}.if`)) return;
        if (shapes.length >= 120) throw new RepresentationError(`${at}: too many shapes.`);
        shapes.push(this.shape(shape, inner, at).map((p) => apply(multiply(m, loop), p)));
      });
    });
    const answer = a.answer;
    if ('count' in answer) {
      const count = Math.round(this.num(answer.count, s, `${at}.answer.count`));
      if (count < 0 || count > shapes.length)
        throw new RepresentationError(`${at}.answer.count is bigger than the shapes.`);
      return { shape: { kind: 'regions', shapes }, expected: { kind: 'regions-count', count } };
    }
    const ids = [...new Set(answer.ids.map((n, i) => Math.round(this.num(n, s, `${at}.answer.ids[${i}]`))))].sort(
      (x, y) => x - y,
    );
    if (ids.some((i) => i < 0 || i >= shapes.length))
      throw new RepresentationError(`${at}.answer.ids: shapes count from 0 to ${shapes.length - 1}.`);
    return { shape: { kind: 'regions', shapes }, expected: { kind: 'regions-ids', ids } };
  }

  private shape(shape: Shape, s: Scope, at: string): XY[] {
    if ('points' in shape) return shape.points.map((p, i) => this.point(p, s, `${at}.points[${i}]`));
    if ('rect' in shape) {
      const [x, y] = this.point(shape.rect.at, s, `${at}.rect.at`),
        [w, h] = this.point(shape.rect.size, s, `${at}.rect.size`);
      return [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ];
    }
    const c = this.point(shape.sector.center, s, `${at}.sector.center`);
    const r = this.num(shape.sector.r, s, `${at}.sector.r`);
    return [
      c,
      ...sample(
        c,
        r,
        this.num(shape.sector.start, s, `${at}.sector.start`),
        this.num(shape.sector.end, s, `${at}.sector.end`),
      ),
    ];
  }

  private segment(
    a: Extract<AnswerBlock, { type: 'segment' }>,
    s: Scope,
    m: Matrix,
    at: string,
  ): { shape: FieldShape; expected: Expected } {
    const grid = this.gridBox(a.grid, s, `${at}.grid`);
    const shape: FieldShape = { kind: 'segment', grid: { ...grid, at: apply(m, grid.at) } };
    const answer = a.answer;
    if ('length' in answer) {
      const length = this.num(answer.length, s, `${at}.answer.length`);
      if (length <= 0) throw new RepresentationError(`${at}.answer.length must be above 0.`);
      return { shape, expected: { kind: 'segment-length', length } };
    }
    return {
      shape,
      expected: {
        kind: 'segment-ends',
        from: this.gridPoint(answer.from, grid, s, `${at}.answer.from`),
        to: this.gridPoint(answer.to, grid, s, `${at}.answer.to`),
      },
    };
  }
}
