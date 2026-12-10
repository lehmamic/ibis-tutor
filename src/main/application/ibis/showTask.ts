import type { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../domain/practice/types.ts';
import { plainText } from './library.ts';

export type ShownTask = {
  shownId: string;
  onScreen: string;
  kind: PracticeTask['kind'];
  choices?: string[];
  solutions: string[];
  hint: string;
  explain: string;
};

export function putTask(practice: Practice, task: PracticeTask, variantOf?: string): ShownTask {
  const { shownId, task: shown } = practice.put(task, variantOf);
  return {
    shownId,
    onScreen: plainText(shown.question),
    kind: shown.kind,
    choices: shown.choices,
    solutions: shown.solutions,
    hint: shown.hint,
    explain: shown.explain,
  };
}
