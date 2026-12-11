// Why any: a template comes from Claude as untrusted JSON; it is rebuilt here field by field from known keys only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { placeholders } from './expression.ts';
import { own } from './expressionSyntax.ts';
import { RepresentationError } from './RepresentationError.ts';
import {
  ANSWERS,
  checkName,
  COMMON,
  DRAW,
  ENUMS,
  expr,
  type FieldKind,
  finite,
  isArcByCenter,
  isArcByEnds,
  isObject,
  kindOf,
  num,
  point,
  type Spec,
  str,
  TEMPLATE_LIMITS,
  tex,
} from './templateRules.ts';
import type { AnswerBlock, DrawBlock, Param, RepresentationTemplate } from './types.ts';

export class TemplateCleaner {
  private blocks = 0;

  template(x: any): RepresentationTemplate {
    if (!isObject(x)) throw new RepresentationError('A template must be an object.');
    const name = str(x.name, 'name', TEMPLATE_LIMITS.name);
    const size = this.size(x.size);
    const params = this.params(x.params);
    const lets = this.lets(x.let, params);
    const alt = this.text(x.alt, 'alt');
    if (!Array.isArray(x.draw) || !x.draw.length) throw new RepresentationError('"draw" needs at least one block.');
    const draw = x.draw.map((b: any, i: number) => this.draw(b, `draw[${i}]`, 0));
    const answers = x.answers === undefined ? [] : this.answers(x.answers);
    return {
      name,
      size,
      alt,
      params,
      ...(Object.keys(lets).length ? { let: lets } : {}),
      draw,
      ...(answers.length ? { answers } : {}),
    };
  }

  private size(x: any): readonly [number, number] {
    const { min, max } = TEMPLATE_LIMITS.size;
    if (!Array.isArray(x) || x.length !== 2 || !x.every((n) => typeof n === 'number' && n >= min && n <= max))
      throw new RepresentationError(`"size" must be [width, height] in mm, each ${min} to ${max}.`);
    return [x[0], x[1]];
  }

  private params(x: any): Record<string, Param> {
    if (x === undefined) return {};
    if (!isObject(x)) throw new RepresentationError('"params" must be an object.');
    const entries = Object.entries(x);
    if (entries.length > TEMPLATE_LIMITS.params) throw new RepresentationError('Too many params.');
    return Object.fromEntries(entries.map(([name, p]) => [checkName(name), this.param(p, name)]));
  }

  private param(p: any, name: string): Param {
    const where = `params.${name}`;
    if (p?.type === 'text') {
      const max = Math.min(TEMPLATE_LIMITS.text, Math.max(1, Math.round(Number(p.max) || 40)));
      const options = Array.isArray(p.options)
        ? p.options.slice(0, TEMPLATE_LIMITS.options).map((o: unknown) => str(o, where, max))
        : undefined;
      return { type: 'text', max, ...(options ? { options } : {}) };
    }
    if (p?.type !== 'number' && p?.type !== 'numbers')
      throw new RepresentationError(`${where}: type must be "number", "numbers" or "text".`);
    const min = finite(p.min, `${where}.min`),
      max = finite(p.max, `${where}.max`);
    if (min > max) throw new RepresentationError(`${where}: min is bigger than max.`);
    const step = p.step === undefined ? undefined : finite(p.step, `${where}.step`);
    if (step !== undefined && step <= 0) throw new RepresentationError(`${where}: step must be above 0.`);
    const base = { min, max, ...(step !== undefined ? { step } : {}) };
    if (p.type === 'number') return { type: 'number', ...base };
    const count = p.count;
    if (
      !Array.isArray(count) ||
      count.length !== 2 ||
      !count.every((c) => Number.isInteger(c) && c >= 0 && c <= TEMPLATE_LIMITS.list) ||
      count[0] > count[1]
    )
      throw new RepresentationError(`${where}.count must be [fewest, most], 0 to ${TEMPLATE_LIMITS.list}.`);
    return { type: 'numbers', ...base, count: [count[0], count[1]] };
  }

  private lets(x: any, params: Record<string, Param>): Record<string, string> {
    if (x === undefined) return {};
    if (!isObject(x)) throw new RepresentationError('"let" must be an object of name: expression.');
    const entries = Object.entries(x);
    if (entries.length > TEMPLATE_LIMITS.lets) throw new RepresentationError('Too many "let" values.');
    return Object.fromEntries(
      entries.map(([name, e]) => {
        if (own(params, name)) throw new RepresentationError(`let.${name}: a param has the same name.`);
        return [checkName(name), expr(e, `let.${name}`)];
      }),
    );
  }

  private count(where: string): void {
    if (++this.blocks > TEMPLATE_LIMITS.blocks) throw new RepresentationError(`${where}: too many blocks.`);
  }

  private draw(b: any, where: string, depth: number): DrawBlock {
    const spec = isObject(b) ? own(DRAW, b.type) : undefined;
    if (!spec)
      throw new RepresentationError(`${where}: unknown block "${b?.type}". Known: ${Object.keys(DRAW).join(', ')}.`);
    this.count(where);
    if (b.type === 'group' && depth >= TEMPLATE_LIMITS.depth)
      throw new RepresentationError(`${where}: groups are nested too deeply.`);
    if (b.type === 'arc' && !(isArcByCenter(b) || isArcByEnds(b)))
      throw new RepresentationError(`${where}: an arc needs center, r, start, end or from, to, bend.`);
    return this.fields(b, spec, where, depth) as DrawBlock;
  }

  private answers(x: any): AnswerBlock[] {
    if (!Array.isArray(x)) throw new RepresentationError('"answers" must be a list.');
    if (x.length > TEMPLATE_LIMITS.answers) throw new RepresentationError('Too many answers.');
    return x.map((a, i) => this.answer(a, `answers[${i}]`));
  }

  private answer(a: any, where: string): AnswerBlock {
    const spec = isObject(a) ? own(ANSWERS, a.type) : undefined;
    if (!spec)
      throw new RepresentationError(
        `${where}: unknown answer "${a?.type}". Known: ${Object.keys(ANSWERS).join(', ')}.`,
      );
    this.count(where);
    const head = {
      type: a.type,
      id: this.text(a.id, `${where}.id`),
      ...(a.label !== undefined ? { label: this.text(a.label, `${where}.label`) } : {}),
      ...(a.solution !== undefined ? { solution: this.text(a.solution, `${where}.solution`) } : {}),
    };
    const rest = this.fields(
      { ...a, answer: undefined },
      { ...spec, required: spec.required.filter((r) => r !== 'answer') },
      where,
      0,
    );
    return { ...rest, ...head, answer: this.answerValue(a, where) } as AnswerBlock;
  }

  private answerValue(a: any, where: string): unknown {
    const at = `${where}.answer`;
    switch (a.type) {
      case 'input':
        if (!ENUMS.inputKind!.includes(a.kind))
          throw new RepresentationError(`${where}.kind must be number, fraction or word.`);
        return a.kind === 'word' ? this.text(a.answer, at) : num(a.answer, at);
      case 'point':
        if (a.line) {
          if (a.snap === undefined) throw new RepresentationError(`${where}: a point on a line needs "snap".`);
          return num(a.answer, at);
        }
        if (!a.grid) throw new RepresentationError(`${where}: a point needs "line" or "grid".`);
        return point(a.answer, at);
      case 'pointer':
        return num(a.answer, at);
      case 'regions':
        if (isObject(a.answer) && a.answer.count !== undefined) return { count: num(a.answer.count, `${at}.count`) };
        if (isObject(a.answer) && Array.isArray(a.answer.ids))
          return { ids: a.answer.ids.slice(0, TEMPLATE_LIMITS.points).map((n: unknown) => num(n, `${at}.ids`)) };
        throw new RepresentationError(`${at} must be { "ids": [...] } or { "count": … }.`);
      case 'segment':
        if (isObject(a.answer) && a.answer.length !== undefined)
          return { length: num(a.answer.length, `${at}.length`) };
        if (isObject(a.answer) && a.answer.from && a.answer.to)
          return { from: point(a.answer.from, `${at}.from`), to: point(a.answer.to, `${at}.to`) };
        throw new RepresentationError(`${at} must be { "from", "to" } or { "length" }.`);
    }
    throw new RepresentationError(`${where}: unknown answer.`);
  }

  private fields(b: any, spec: Spec, where: string, depth: number): Record<string, unknown> {
    const out: Record<string, unknown> = { type: b.type };
    for (const key of spec.required)
      if (b[key] === undefined) throw new RepresentationError(`${where}: "${key}" is missing.`);
    for (const key of [...spec.required, ...spec.optional, ...COMMON]) {
      if (b[key] === undefined) continue;
      out[key] = this.field(kindOf(b.type, key), b[key], `${where}.${key}`, depth);
    }
    return out;
  }

  private field(kind: FieldKind, v: any, where: string, depth: number): unknown {
    const options = ENUMS[kind];
    if (options) {
      if (!options.includes(v)) throw new RepresentationError(`${where} must be one of ${options.join(', ')}.`);
      return v;
    }
    switch (kind) {
      case 'num':
        return num(v, where);
      case 'point':
        return point(v, where);
      case 'points':
        if (!Array.isArray(v) || v.length < 2 || v.length > TEMPLATE_LIMITS.points)
          throw new RepresentationError(`${where} must be a list of 2 to ${TEMPLATE_LIMITS.points} points.`);
        return v.map((p, i) => point(p, `${where}[${i}]`));
      case 'text':
        return this.text(v, where);
      case 'tex':
        return tex(v, where);
      case 'expr':
        return expr(v, where);
      case 'bool':
        if (typeof v !== 'boolean') throw new RepresentationError(`${where} must be true or false.`);
        return v;
      case 'repeat':
        return this.repeat(v, where);
      case 'labels':
        return this.labels(v, where);
      case 'items':
        if (!Array.isArray(v) || !v.length) throw new RepresentationError(`${where} needs at least one block.`);
        return v.map((b, i) => this.draw(b, `${where}[${i}]`, depth + 1));
      case 'grid':
        return this.gridArea(v, where);
      case 'line':
        if (!isObject(v)) throw new RepresentationError(`${where} must be { from, to, min, max }.`);
        return {
          from: point(v.from, `${where}.from`),
          to: point(v.to, `${where}.to`),
          min: num(v.min, `${where}.min`),
          max: num(v.max, `${where}.max`),
        };
      case 'shapes':
        return this.shapes(v, where);
    }
    throw new RepresentationError(`${where}: unknown field.`);
  }

  private text(v: any, where: string): string {
    const s = str(v, where, TEMPLATE_LIMITS.text);
    if (/[<>]/.test(s)) throw new RepresentationError(`${where}: texts may not contain < or >.`);
    for (const p of placeholders(s)) expr(p, `${where} {${p}}`);
    return s;
  }

  private repeat(v: any, where: string): unknown {
    const loops = Array.isArray(v) ? v : [v];
    if (!loops.length || loops.length > 3) throw new RepresentationError(`${where}: 1 to 3 loops.`);
    const clean = loops.map((l, i) => {
      const at = `${where}[${i}]`;
      if (!isObject(l)) throw new RepresentationError(`${at} must be { count, as, step, rotate }.`);
      return {
        count: num(l.count, `${at}.count`),
        ...(l.as !== undefined ? { as: checkName(String(l.as)) } : {}),
        ...(l.step !== undefined ? { step: point(l.step, `${at}.step`) } : {}),
        ...(l.rotate !== undefined ? { rotate: num(l.rotate, `${at}.rotate`) } : {}),
      };
    });
    return Array.isArray(v) ? clean : clean[0];
  }

  private labels(v: any, where: string): unknown {
    if (!isObject(v)) throw new RepresentationError(`${where} must be { text, if, offset, size }.`);
    return {
      text: this.text(v.text, `${where}.text`),
      ...(v.if !== undefined ? { if: expr(v.if, `${where}.if`) } : {}),
      ...(v.offset !== undefined ? { offset: point(v.offset, `${where}.offset`) } : {}),
      ...(v.size !== undefined ? { size: num(v.size, `${where}.size`) } : {}),
    };
  }

  private gridArea(v: any, where: string): unknown {
    if (!isObject(v)) throw new RepresentationError(`${where} must be { at, cols, rows, cell }.`);
    return {
      at: point(v.at, `${where}.at`),
      cols: num(v.cols, `${where}.cols`),
      rows: num(v.rows, `${where}.rows`),
      cell: num(v.cell, `${where}.cell`),
    };
  }

  private shapes(v: any, where: string): unknown {
    if (!Array.isArray(v) || !v.length || v.length > TEMPLATE_LIMITS.points)
      throw new RepresentationError(`${where} must be a list of 1 to ${TEMPLATE_LIMITS.points} shapes.`);
    return v.map((s, i) => {
      const at = `${where}[${i}]`;
      if (!isObject(s)) throw new RepresentationError(`${at} must be a shape.`);
      const common = {
        ...(s.if !== undefined ? { if: expr(s.if, `${at}.if`) } : {}),
        ...(s.repeat !== undefined ? { repeat: this.repeat(s.repeat, `${at}.repeat`) } : {}),
      };
      if (s.points) return { points: this.field('points', s.points, `${at}.points`, 0), ...common };
      if (isObject(s.rect))
        return {
          rect: { at: point(s.rect.at, `${at}.rect.at`), size: point(s.rect.size, `${at}.rect.size`) },
          ...common,
        };
      if (isObject(s.sector))
        return {
          sector: {
            center: point(s.sector.center, `${at}.sector.center`),
            r: num(s.sector.r, `${at}.sector.r`),
            start: num(s.sector.start, `${at}.sector.start`),
            end: num(s.sector.end, `${at}.sector.end`),
          },
          ...common,
        };
      throw new RepresentationError(`${at} needs "points", "rect" or "sector".`);
    });
  }
}
