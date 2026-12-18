import { RuleError } from '../RuleError.ts';
import { cleanText } from './text.ts';
import type { NoteFeedback, SheetFeedbackReason } from './types.ts';

export const FEEDBACK_LABELS: Readonly<Record<SheetFeedbackReason, string>> = {
  otherWay: 'Anderer Lösungsweg als in der Schule',
  looksDifferent: 'Sieht anders aus als im Heft',
  tooHard: 'Zu schwer',
  tooEasy: 'Zu leicht',
  unclear: 'Aufgabe unklar',
};

export const WAY_MISSING = 'Schreib kurz, wie ihr es in der Schule macht.';

// Why only here a text is needed: a different way without the way itself helps nobody.
export function feedbackText(reason: SheetFeedbackReason, text: unknown, length: number): string {
  const clean = cleanText(text, length);
  if (clean) return clean;
  if (reason === 'otherWay') throw new RuleError(WAY_MISSING, 'A different way needs the way as text.');
  return FEEDBACK_LABELS[reason];
}

export const ownWords = (text: string, feedback: Pick<NoteFeedback, 'reason'>): string =>
  text === FEEDBACK_LABELS[feedback.reason] ? '' : text;
