import { choseNothing } from '../../domain/practice/practiceArea.ts';
import { defaultArea } from '../practice/defaultArea.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

type SheetAsk = { stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean };

export async function withSheetArea<T extends SheetAsk>(
  deps: WorksheetDeps,
  kidId: string,
  subjectId: string | undefined,
  asked: T,
): Promise<T> {
  if (!subjectId || !choseNothing(asked)) return asked;
  const [content, learning, subjects] = await Promise.all([
    deps.content.read(kidId),
    deps.learning.read(kidId),
    deps.subjects.read(kidId),
  ]);
  const area = await defaultArea(deps, kidId, subjectId, 'sheet', {
    tasks: content.tasks,
    words: content.words,
    subjects: subjects.list(),
    states: learning.states,
  });
  return { ...asked, ...area };
}
