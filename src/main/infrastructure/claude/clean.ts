// clean.ts – Checks what Claude sends before it goes into the app.
//
// Claude is clever, but we never trust its answers blindly: we only keep the fields we expect,
// make every text short and throw away exercises that cannot work (e.g. the right answer is missing).

import { safeSvg } from "../../domain/svg.ts";
import type { Graphic, Task } from "../../../shared/views/content.ts";
import type { MaterialResult } from "../../../shared/views/material.ts";

// Only keep the fields we expect, and make every text short. Never trust data blindly.
// pages: how many files Claude read for it (one material can have many pages): each page may bring its words and tasks.
export function clean(d: Record<string, unknown>, pages = 1): MaterialResult {
  const n = Math.max(1, Math.floor(pages));
  const str = (s: unknown, n: number) => String(s || "").slice(0, n);
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  return {
    summary: str(d.summary, 400),
    kind: d.kind === "worksheet" ? "worksheet" : d.kind === "exercises" ? "exercises" : "textbook",
    tasks: list(d.tasks).slice(0, 60 * n).map(cleanTask).filter((t): t is Omit<Task, "id" | "subject"> => t !== null),
    words: list(d.words).slice(0, 200 * n).map((w) => ({ question: str(w.question, 120), answer: str(w.answer, 120) })).filter((w) => w.question && w.answer),
    stumblingBlocks: list(d.stumblingBlocks).slice(0, 10).map((s) => str(s, 160)),
    goals: list(d.goals).slice(0, 10).map((s) => str(s, 160)),
  };
}

// Check one exercise from Claude. Anything strange is thrown away.
export function cleanTask(x: any): Omit<Task, "id" | "subject"> | null {
  const str = (s: unknown, n: number) => String(s ?? "").slice(0, n);
  const kind = ["choice", "word", "number"].includes(x?.kind) ? x.kind : null;
  const solutions = Array.isArray(x?.solutions) ? x.solutions.slice(0, 6).map((s: unknown) => str(s, 120)).filter(Boolean) : [];
  if (!kind || !solutions.length) return null;
  const question = (Array.isArray(x.question) ? x.question : [x.question]).slice(0, 6)
    .map((p: any) => (typeof p === "string" ? str(p, 300) : p && typeof p.big === "string" ? { big: str(p.big, 200), ...(p.lang ? { lang: str(p.lang, 5) } : {}) } : null))
    .filter(Boolean);
  const choices = kind === "choice" && Array.isArray(x.choices) ? [...new Set(x.choices.slice(0, 5).map((c: unknown) => str(c, 120)))] as string[] : undefined;
  if (kind === "choice" && !choices?.includes(solutions[0])) return null; // the right answer must be one of the choices
  return {
    topic: str(x.topic, 60) || "Übung", level: Math.min(5, Math.max(1, Number(x.level) || 1)), kind, question, choices, solutions,
    explain: str(x.explain, 400), hint: str(x.hint, 200), graphic: cleanGraphic(x.graphic),
  };
}

function cleanGraphic(g: any): Graphic | undefined {
  const svg = g?.type === "svg" ? safeSvg(String(g.svg || "")) : null;
  return svg ? { type: "svg", svg, alt: String(g.alt || "Grafik").slice(0, 120) } : undefined;
}

// A variant of an approved task: same kind and topic, at most one level easier or harder, no picture.
// Throws an error Claude can read when something does not fit.
export type VariantInput = { question: unknown; choices?: string[]; solutions: string[]; hint: string; explain: string; level?: number };
export function makeVariant(base: Task, input: VariantInput): Omit<Task, "id" | "subject"> {
  const level = Math.min(5, Math.max(1, Math.round(input.level ?? base.level)));
  if (Math.abs(level - base.level) > 1) throw new Error("A variant may be at most one level easier or harder than its base.");
  const clean = cleanTask({ ...input, kind: base.kind, topic: base.topic, level, graphic: undefined });
  if (!clean) throw new Error(base.kind === "choice" ? "Invalid variant: the right answer (solutions[0]) must be one of the choices." : "Invalid variant: it needs a question and at least one solution.");
  return clean;
}
