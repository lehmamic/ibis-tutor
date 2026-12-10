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
  const run = practice.put(task, variantOf);
  return {
    shownId: run.shownId,
    onScreen: plainText(task.question),
    kind: task.kind,
    choices: task.choices,
    solutions: task.solutions,
    hint: task.hint,
    explain: task.explain,
  };
}
