import type { Hint } from '../../domain/content/hintSteps.ts';
import type { ListenLine } from '../../domain/languages/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../domain/practice/types.ts';
import { HELD_TASK_NOTE } from './answerNote.ts';
import { plainText } from './library.ts';

export type ShownTask = {
  shownId: string;
  onScreen: string;
  kind: PracticeTask['kind'];
  choices?: string[];
  solutions: string[];
  heard?: ListenLine[];
  hint: Hint;
  explain: string;
  held?: true;
  note?: string;
};

export function putTask(practice: Practice, task: PracticeTask, variantOf?: string): ShownTask {
  const held = practice.waitsForKid;
  const { shownId, task: shown } = practice.put(task, variantOf);
  return {
    shownId,
    onScreen: plainText(shown.question),
    kind: shown.kind,
    choices: shown.choices,
    solutions: shown.solutions,
    ...(shown.listen ? { heard: shown.listen.lines } : {}),
    hint: shown.hint,
    explain: shown.explain,
    ...(held ? { held: true, note: HELD_TASK_NOTE } : {}),
  };
}
