import { KidError } from '../../domain/KidError.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import type { AnswerOutcome } from '../../domain/practice/types.ts';

export const NO_PRACTICE = 'Keine Übung offen.';

export type AnswerTo = { text: string; startedAt?: string; shownId?: string };

export function submitAnswer(practice: Practice | null, { text, startedAt, shownId }: AnswerTo): AnswerOutcome {
  if (!practice || practice.isDone || (startedAt && practice.info.startedAt !== startedAt))
    throw new KidError(NO_PRACTICE);
  return shownId && practice.current?.shownId !== shownId
    ? { counted: false, ok: false, attempt: 0, tries: practice.tries, shownId, over: false }
    : practice.answer(text);
}
