// Why any: Claude's answers are untrusted JSON; cleanTask reads them field by field and checks each one.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { languageTag } from '../languages/languageTag.ts';
import { isFormKind } from '../practice/formKinds.ts';
import { solutionLine } from '../representations/kidScene.ts';
import { ORIGINAL_NAME } from '../representations/linkTemplates.ts';
import { resolveRepresentation } from '../representations/resolve.ts';
import { cleanTemplate, RepresentationError } from '../representations/template.ts';
import type { Representation, RepresentationSource, RepresentationTemplate, Scene } from '../representations/types.ts';
import { cleanHint, type Hint } from './hintSteps.ts';
import { clampLevel, TASK_LEVELS } from './levels.ts';
import { checkProblem, cleanCheck, cleanReading, needsCheck, type SubjectRef } from './mathContent.ts';
import type { Task, TaskKind } from './types.ts';

const KINDS: readonly TaskKind[] = ['choice', 'word', 'number', 'representation'];

type Drawn = { representation: Representation; scene: Scene };

function drawn(template: RepresentationTemplate, values: unknown, source?: RepresentationSource): Drawn {
  const representation = { template, values, ...(source ? { source } : {}) } as Representation;
  return { representation, scene: resolveRepresentation(representation) };
}

function cleanSource(x: any): RepresentationSource | undefined {
  return x && typeof x.id === 'string' && Number.isInteger(x.version) && x.version > 0
    ? { id: x.id.slice(0, 40), version: x.version }
    : undefined;
}

export function cleanRepresentation(x: any): Drawn | null {
  if (!x || typeof x !== 'object') return null;
  try {
    return drawn(cleanTemplate(x.template), x.values, cleanSource(x.source));
  } catch (e) {
    if (e instanceof RepresentationError) return null;
    throw e;
  }
}

export function cleanTask(x: any): Omit<Task, 'id' | 'subject'> | null {
  const str = (s: unknown, n: number) => String(s ?? '').slice(0, n);
  const original = typeof x?.original === 'string' && ORIGINAL_NAME.test(x.original) ? x.original : undefined;
  const cleaned = x?.representation === undefined ? undefined : cleanRepresentation(x.representation);
  // Why: a figure that does not resolve is left out when the task has its crop from the sheet; the kid sees that one.
  const figure = cleaned === null && original ? undefined : cleaned;
  if (figure === null) return null;
  const answersInFigure = !!figure?.scene.fields.length;
  const kind: TaskKind | null = answersInFigure ? 'representation' : KINDS.includes(x?.kind) ? x.kind : null;
  if (kind === 'representation' && !answersInFigure) return null;
  const solutions = figure && answersInFigure ? [solutionLine(figure.scene)] : cleanSolutions(x?.solutions, str);
  if (!kind || !solutions.length) return null;
  const question = (Array.isArray(x.question) ? x.question : [x.question])
    .slice(0, 6)
    .map((p: any) => {
      if (typeof p === 'string') return str(p, 300);
      if (!p || typeof p.big !== 'string') return null;
      const lang = languageTag(p.lang);
      return { big: str(p.big, 200), ...(lang ? { lang } : {}) };
    })
    .filter(Boolean);
  const answerLang = languageTag(x.answerLang);
  const choices =
    kind === 'choice' && Array.isArray(x.choices)
      ? ([...new Set(x.choices.slice(0, 5).map((c: unknown) => str(c, 120)))] as string[])
      : undefined;
  if (kind === 'choice' && !choices?.includes(solutions[0])) return null;
  const strict =
    kind === 'word' && Array.isArray(x.strict) ? [...new Set((x.strict as unknown[]).filter(isFormKind))] : [];
  const check = cleanCheck(x.check);
  return {
    topic: str(x.topic, 60) || 'Übung',
    level: clampLevel(Number(x.level) || TASK_LEVELS.easiest),
    kind,
    question,
    choices,
    solutions,
    ...(answerLang ? { answerLang } : {}),
    explain: str(x.explain, 400),
    hint: cleanHint(x.hint),
    ...(figure ? { representation: figure.representation } : {}),
    ...(original ? { original } : {}),
    ...(strict.length ? { strict } : {}),
    ...cleanReading(x),
    ...(check ? { check } : {}),
  };
}

function cleanSolutions(x: unknown, str: (s: unknown, n: number) => string): string[] {
  return Array.isArray(x)
    ? x
        .slice(0, 6)
        .map((s: unknown) => str(s, 120))
        .filter(Boolean)
    : [];
}

export type VariantInput = {
  question: unknown;
  choices?: string[];
  solutions?: string[];
  values?: unknown;
  hint: Hint;
  explain: string;
  level?: number;
  check?: unknown;
};

const VARIANT_MARK = '~v';

export function variantId(baseId: string, shown: number): string {
  return baseId + VARIANT_MARK + shown;
}

export function baseTaskId(taskId: string): string {
  const mark = taskId.lastIndexOf(VARIANT_MARK);
  return mark > 0 && /^\d+$/.test(taskId.slice(mark + VARIANT_MARK.length)) ? taskId.slice(0, mark) : taskId;
}

export const VARIANT_NEEDS_CHECK =
  'A maths variant needs check {way, result, script}: solve it, then check it another way.';

export const NO_LISTENING_VARIANT =
  'A listening task has no variants: its text was approved as it is. Show it with show_task.';

export function makeVariant(base: Task, input: VariantInput, subject: SubjectRef): Omit<Task, 'id' | 'subject'> {
  if (base.listen) throw new Error(NO_LISTENING_VARIANT);
  const level = clampLevel(Math.round(input.level ?? base.level));
  if (Math.abs(level - base.level) > 1)
    throw new Error('A variant may be at most one level easier or harder than its base.');
  const representation = base.representation ? variantRepresentation(base.representation, input.values) : undefined;
  const clean = cleanTask({
    ...input,
    kind: base.kind,
    topic: base.topic,
    level,
    representation,
    strict: base.strict,
    answerLang: base.answerLang,
  });
  if (!clean)
    throw new Error(
      base.kind === 'choice'
        ? 'Invalid variant: the right answer (solutions[0]) must be one of the choices.'
        : 'Invalid variant: it needs a question and at least one solution.',
    );
  if (base.check || needsCheck(subject, clean.kind)) refuseUnchecked(clean);
  return clean;
}

function refuseUnchecked(variant: Omit<Task, 'id' | 'subject'>): void {
  const problem = checkProblem(variant);
  if (problem === 'missing') throw new Error(VARIANT_NEEDS_CHECK);
  if (problem === 'mismatch')
    throw new Error(
      `The check does not agree: check.result is "${variant.check?.result}", but solutions[0] is "${variant.solutions[0]}". check.result holds only the solution the check confirms, no calculation. If they really differ, solve the variant again.`,
    );
}

function variantRepresentation(base: Representation, values: unknown): Representation {
  const given = values === undefined ? base.values : values;
  try {
    return drawn(base.template, given, base.source).representation;
  } catch (e) {
    if (e instanceof RepresentationError) throw new Error(`Invalid variant values: ${e.message}`, { cause: e });
    throw e;
  }
}
