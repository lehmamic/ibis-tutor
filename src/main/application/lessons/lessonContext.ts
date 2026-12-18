import type { LessonContext } from '../../domain/lessons/cleanLesson.ts';
import { repeatsHomework } from '../../domain/material/homework.ts';
import { homeworkNow } from '../methods/homeworkNow.ts';
import type { LessonDeps } from './LessonDeps.ts';
import type { LessonPlace } from './lessonPlace.ts';

// Why one place: the prompt names exactly what cleanLesson later accepts, so Claude cannot cite anything else.
export async function lessonContext(deps: LessonDeps, kidId: string, place: LessonPlace): Promise<LessonContext> {
  const [glossary, book, homework] = await Promise.all([
    deps.glossary.read(kidId),
    deps.lessons.read(kidId),
    homeworkNow(deps, kidId),
  ]);
  return {
    math: place.math,
    isHomework: (question) => repeatsHomework(question, homework),
    sources: place.sources.map((s) => ({ materialId: s.materialId, label: s.title })),
    glossary: glossary.list(place.subject.id).map((t) => t.term),
    lessons: book
      .list()
      .filter((l) => l.status === 'ready' && l.subject === place.subject.id)
      .map((l) => l.id),
  };
}
