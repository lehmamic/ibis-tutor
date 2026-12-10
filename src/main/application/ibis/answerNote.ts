import type { AnswerOutcome } from '../../domain/practice/types.ts';

function verdict(r: AnswerOutcome): string {
  if (r.ok) return 'right';
  const parts = [r.tag && `mistake: ${r.tag}`, r.hint && `the app showed: "${r.hint}"`].filter(Boolean).join('; ');
  return (
    'wrong' +
    (parts ? ` (${parts})` : '') +
    (r.over ? '. No tries left: the screen shows the solution now.' : '. The task stays open for another try.')
  );
}

export function answerNote(r: AnswerOutcome, text: string, mode: 'learn' | 'test'): string {
  if (mode === 'test')
    return `[app] Answer to task ${r.shownId} recorded (${r.ok ? 'right' : 'wrong'}; test mode: no feedback to the kid, show the next task or finish).`;
  return `[app] Answer to task ${r.shownId} (try ${r.attempt} of ${r.tries}): "${text}" → ${verdict(r)}`;
}

export const uncheckedAnswerNote = (text: string, reason?: string): string =>
  `[app] The answer "${text}" could not be checked.${reason ? ` The app said: "${reason}"` : ''} Tell the kid in one sentence and ask them to try again.`;

export const staleAnswerNote = (text: string, shownId: string): string =>
  `[app] The answer "${text}" came for task ${shownId}, which is no longer on the screen. It was not counted.`;
