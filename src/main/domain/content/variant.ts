// variant.ts – The rules for one exercise that comes from Claude: only the fields we expect, every text short, and
// exercises that cannot work (e.g. the right answer is missing) are thrown away. A variant of an approved task
// follows the same rules (a practice with Ibis, a worksheet Ibis puts together).
// Claude's answers are untrusted JSON: cleanTask reads them field by field and checks each one, so they are typed any here.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { safeSvg } from '../svg.ts';
import type { Graphic, Task } from './types.ts';

// Check one exercise from Claude. Anything strange is thrown away.
export function cleanTask(x: any): Omit<Task, 'id' | 'subject'> | null {
  const str = (s: unknown, n: number) => String(s ?? '').slice(0, n);
  const kind = ['choice', 'word', 'number'].includes(x?.kind) ? x.kind : null;
  const solutions = Array.isArray(x?.solutions)
    ? x.solutions
        .slice(0, 6)
        .map((s: unknown) => str(s, 120))
        .filter(Boolean)
    : [];
  if (!kind || !solutions.length) return null;
  const question = (Array.isArray(x.question) ? x.question : [x.question])
    .slice(0, 6)
    .map((p: any) =>
      typeof p === 'string'
        ? str(p, 300)
        : p && typeof p.big === 'string'
          ? { big: str(p.big, 200), ...(p.lang ? { lang: str(p.lang, 5) } : {}) }
          : null,
    )
    .filter(Boolean);
  const choices =
    kind === 'choice' && Array.isArray(x.choices)
      ? ([...new Set(x.choices.slice(0, 5).map((c: unknown) => str(c, 120)))] as string[])
      : undefined;
  if (kind === 'choice' && !choices?.includes(solutions[0])) return null; // the right answer must be one of the choices
  return {
    topic: str(x.topic, 60) || 'Übung',
    level: Math.min(5, Math.max(1, Number(x.level) || 1)),
    kind,
    question,
    choices,
    solutions,
    explain: str(x.explain, 400),
    hint: str(x.hint, 200),
    graphic: cleanGraphic(x.graphic),
  };
}

function cleanGraphic(g: any): Graphic | undefined {
  const svg = g?.type === 'svg' ? safeSvg(String(g.svg || '')) : null;
  return svg ? { type: 'svg', svg, alt: String(g.alt || 'Grafik').slice(0, 120) } : undefined;
}

// A variant of an approved task: same kind and topic, at most one level easier or harder, no picture.
// Throws an error Claude can read when something does not fit.
export type VariantInput = {
  question: unknown;
  choices?: string[];
  solutions: string[];
  hint: string;
  explain: string;
  level?: number;
};
export function makeVariant(base: Task, input: VariantInput): Omit<Task, 'id' | 'subject'> {
  const level = Math.min(5, Math.max(1, Math.round(input.level ?? base.level)));
  if (Math.abs(level - base.level) > 1)
    throw new Error('A variant may be at most one level easier or harder than its base.');
  const clean = cleanTask({ ...input, kind: base.kind, topic: base.topic, level, graphic: undefined });
  if (!clean)
    throw new Error(
      base.kind === 'choice'
        ? 'Invalid variant: the right answer (solutions[0]) must be one of the choices.'
        : 'Invalid variant: it needs a question and at least one solution.',
    );
  return clean;
}
