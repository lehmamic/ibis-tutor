import type { Task } from '../content/types.ts';
import { cleanTask } from '../content/variant.ts';
import { languageTag } from '../languages/languageTag.ts';
import type { Listen, ListenLine } from '../languages/types.ts';

type NewTask = Omit<Task, 'id' | 'subject'>;

export const LISTENING = { texts: 10, lines: 12, characters: 600, questions: 5, title: 80, speaker: 30 } as const;

const ASKED_KINDS: readonly unknown[] = ['choice', 'word'];

const textOf = (x: unknown, n: number): string => (typeof x === 'string' ? x.trim().slice(0, n) : '');
const listOf = (x: unknown): Record<string, unknown>[] =>
  Array.isArray(x) ? x.filter((i): i is Record<string, unknown> => !!i && typeof i === 'object') : [];

function linesOf(raw: unknown): ListenLine[] {
  const lines = listOf(raw)
    .slice(0, LISTENING.lines)
    .flatMap((line): ListenLine[] => {
      const text = textOf(line.text, LISTENING.characters);
      const speaker = textOf(line.speaker, LISTENING.speaker);
      return text ? [{ ...(speaker ? { speaker } : {}), text }] : [];
    });
  // Why dropped and not cut: a text that breaks off no longer answers its own questions.
  return lines.reduce((n, line) => n + line.text.length, 0) <= LISTENING.characters ? lines : [];
}

// Why every question is a task of its own: approval, moving, withdrawing and the learning state then work as they are.
export function listeningTasks(
  raw: unknown[],
  pages: number,
  fileOf: (item: unknown) => string | undefined,
): NewTask[] {
  return listOf(raw)
    .slice(0, LISTENING.texts * pages)
    .flatMap((text, i): NewTask[] => {
      const lang = languageTag(text.lang);
      const lines = linesOf(text.lines);
      const questions = listOf(text.questions)
        .slice(0, LISTENING.questions)
        .filter((q) => ASKED_KINDS.includes(q.kind) && !q.representation)
        .flatMap((q) => cleanTask({ topic: 'Hörverstehen', ...q }) ?? []);
      if (!lang || !lines.length || !questions.length) return [];
      const title = textOf(text.title, LISTENING.title);
      const listen: Listen = {
        textId: `l${i + 1}`,
        ...(title ? { title } : {}),
        lang,
        lines,
        questions: questions.length,
      };
      const file = fileOf(text);
      return questions.map((q) => ({ ...q, listen, ...(file ? { file } : {}) }));
    });
}
