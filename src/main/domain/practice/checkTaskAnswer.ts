import { checkFigure, figureAnswerText, missingFields } from '../representations/checkFigure.ts';
import { sceneOf } from '../representations/resolve.ts';
import { checkAnswer, WRITE_SOMETHING } from './checkAnswer.ts';
import type { CheckResult, PracticeTask } from './types.ts';

type Checked = Pick<PracticeTask, 'kind' | 'solutions'> &
  Partial<Pick<PracticeTask, 'subject' | 'strict' | 'rules' | 'representation'>>;

export const ANSWER_LENGTH = 4000;
export const FILL_ALL = 'Es fehlt noch etwas in der Darstellung: ';

const figureOf = (task: Checked) =>
  task.kind === 'representation' && task.representation ? sceneOf(task.representation) : null;

export function checkTaskAnswer(task: Checked, given: string): CheckResult {
  const scene = figureOf(task);
  return scene ? checkFigure(scene, given, { subject: task.subject, language: task.rules }) : checkAnswer(task, given);
}

export function answerText(task: Checked, given: string): string {
  const scene = figureOf(task);
  return scene ? figureAnswerText(scene, given) : given;
}

export function unansweredHint(task: Checked, given: string): string | null {
  const scene = figureOf(task);
  if (!scene) return given.trim() || task.kind === 'choice' ? null : WRITE_SOMETHING;
  const missing = missingFields(scene, given);
  return missing.length ? FILL_ALL + missing.join(', ') + '.' : null;
}
