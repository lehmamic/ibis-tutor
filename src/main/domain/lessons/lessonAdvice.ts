import { simplify } from '../practice/checkAnswer.ts';
import type { LessonProps } from './types.ts';

export type LessonAdvice = { recommend: 'new' | 'stuck'; lessonId?: string; focus?: string };

type AdviceLesson = Pick<LessonProps, 'id' | 'focus' | 'progress'>;

const forFocus = (lessons: readonly AdviceLesson[], focus: string) =>
  lessons.find((l) => simplify(l.focus ?? '') === simplify(focus));

// Why the app and not Ibis: a lesson is the second method of the toolbox, and the app decides what comes next.
export function lessonAdvice(
  topic: { practised: number },
  blocks: readonly { label: string; stuck: boolean }[],
  lessons: readonly AdviceLesson[],
): LessonAdvice | null {
  const stuck = blocks.find((b) => b.stuck);
  if (stuck) {
    const lesson = forFocus(lessons, stuck.label);
    return { recommend: 'stuck', focus: stuck.label, ...(lesson ? { lessonId: lesson.id } : {}) };
  }
  const fresh = lessons.find((l) => !l.progress.finished && !l.focus);
  return topic.practised === 0 && fresh ? { recommend: 'new', lessonId: fresh.id } : null;
}
