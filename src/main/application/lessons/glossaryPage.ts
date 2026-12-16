import type { GlossaryPageView } from '../../../shared/views/lessons.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { closedDuringMockExam } from './mockExam.ts';

const SORT_LOCALE = 'de-CH';

export async function glossaryPage(deps: LessonDeps, kidId: string, subjectId: string): Promise<GlossaryPageView> {
  await closedDuringMockExam(deps, kidId);
  const subject = (await deps.subjects.read(kidId)).byId(subjectId);
  if (!subject)
    throw new RuleError(
      'Dieses Fach gibt es nicht.',
      `Unknown subject: ${subjectId}. Use a subject id from the overview.`,
    );
  const terms = (await deps.glossary.read(kidId))
    .list(subject.id)
    .map((t) => ({ term: t.term, definition: t.definition }))
    .sort((a, b) => a.term.localeCompare(b.term, SORT_LOCALE, { sensitivity: 'base' }));
  return { subjectId: subject.id, subject: subject.name, terms };
}
