import { checkFigure, missingFields } from '../representations/checkFigure.ts';
import { resolveRepresentation } from '../representations/resolve.ts';
import { checkAnswer, WRITE_SOMETHING } from './checkAnswer.ts';
import type { CheckResult, PracticeTask } from './types.ts';

type Checked = Pick<PracticeTask, 'kind' | 'solutions'> &
  Partial<Pick<PracticeTask, 'subject' | 'strict' | 'representation'>>;

export const FILL_ALL = 'Es fehlt noch etwas in der Darstellung: ';

export function checkTaskAnswer(task: Checked, given: string): CheckResult {
  if (task.kind !== 'representation' || !task.representation) return checkAnswer(task, given);
  return checkFigure(resolveRepresentation(task.representation), given, { subject: task.subject });
}

export function unansweredHint(task: Checked, given: string): string | null {
  if (task.kind !== 'representation' || !task.representation)
    return given.trim() || task.kind === 'choice' ? null : WRITE_SOMETHING;
  const missing = missingFields(resolveRepresentation(task.representation), given);
  return missing.length ? FILL_ALL + missing.join(', ') + '.' : null;
}
