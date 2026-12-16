import { Entity } from '../Entity.ts';
import { simplify } from '../practice/checkAnswer.ts';
import { RuleError } from '../RuleError.ts';
import type { LessonAnswered, LessonFinished, LessonReady, LessonWithdrawn } from './events.ts';
import type { LessonProps, LessonRequest, LessonsFile } from './types.ts';

export type NewLesson = Omit<LessonProps, 'status' | 'progress'>;

export type TopicMatch = (topicId: string) => boolean;

export const lessonGone = (): RuleError =>
  new RuleError('Diese Lektion gibt es nicht.', 'Unknown lesson id. Use a lessonId from list_lessons.');

const copy = (lesson: LessonProps): LessonProps => structuredClone(lesson);

export const sameRequest = (lesson: Pick<LessonProps, 'objective' | 'focus'>, request: Omit<LessonRequest, 'reason'>) =>
  simplify(lesson.objective) === simplify(request.objective) &&
  simplify(lesson.focus ?? '') === simplify(request.focus ?? '');

export const questionIndexes = (lesson: Pick<LessonProps, 'blocks'>): number[] =>
  lesson.blocks.flatMap((b, i) => (b.type === 'question' ? [i] : []));

export class LessonBook extends Entity {
  readonly #lessons: LessonProps[];

  private constructor(kidId: string, file: LessonsFile) {
    super(kidId);
    this.#lessons = file.map(copy);
  }

  static restore(kidId: string, file: LessonsFile): LessonBook {
    return new LessonBook(kidId, file);
  }

  toFiles(): { lessons: LessonsFile } {
    return { lessons: this.#lessons.map(copy) };
  }

  list(): LessonProps[] {
    return this.#lessons.map(copy);
  }

  find(lessonId: string): LessonProps | undefined {
    const lesson = this.#lessons.find((l) => l.id === lessonId);
    return lesson && copy(lesson);
  }

  ready(lessonId: string): LessonProps {
    const lesson = this.find(lessonId);
    if (!lesson || lesson.status !== 'ready') throw lessonGone();
    return lesson;
  }

  ofTopic(match: TopicMatch): LessonProps[] {
    return this.#lessons.filter((l) => l.status === 'ready' && match(l.topicId)).map(copy);
  }

  matching(match: TopicMatch, request: Omit<LessonRequest, 'reason'>): LessonProps | undefined {
    return this.ofTopic(match).find((l) => sameRequest(l, request));
  }

  add(lesson: NewLesson): LessonProps {
    const existing = this.#lessons.find((l) => l.id === lesson.id);
    if (existing) return copy(existing);
    const made: LessonProps = { ...structuredClone(lesson), status: 'ready', progress: { solved: [] } };
    this.#lessons.push(made);
    const event: LessonReady = {
      type: 'LessonReady',
      lessonId: made.id,
      topicId: made.topicId,
      title: made.title,
      by: made.by,
    };
    this.raise(event);
    return copy(made);
  }

  withdraw(lessonId: string): boolean {
    const lesson = this.#lessons.find((l) => l.id === lessonId);
    if (!lesson || lesson.status === 'withdrawn') return false;
    lesson.status = 'withdrawn';
    const event: LessonWithdrawn = {
      type: 'LessonWithdrawn',
      lessonId,
      topicId: lesson.topicId,
      title: lesson.title,
    };
    this.raise(event);
    return true;
  }

  withdrawCiting(materialId: string): string[] {
    const cites = (l: LessonProps) =>
      l.mainSource.materialId === materialId ||
      l.blocks.some((b) => 'source' in b && b.source.materialId === materialId);
    return this.#lessons
      .filter((l) => l.status === 'ready' && cites(l))
      .map((l) => l.id)
      .filter((id) => this.withdraw(id));
  }

  // Why the open question only: the next part unlocks after a right answer, so no question can be skipped.
  answer(lessonId: string, block: number, correct: boolean): void {
    const lesson = this.#lessons.find((l) => l.id === lessonId && l.status === 'ready');
    if (!lesson) throw lessonGone();
    if (block !== this.openQuestion(lesson))
      throw new RuleError('Beantworte zuerst die offene Frage.', 'Only the first open question can be answered.');
    if (correct) lesson.progress.solved.push(block);
    const event: LessonAnswered = { type: 'LessonAnswered', lessonId, topicId: lesson.topicId, block, correct };
    this.raise(event);
  }

  openQuestion(lesson: Pick<LessonProps, 'blocks' | 'progress'>): number | undefined {
    return questionIndexes(lesson).find((i) => !lesson.progress.solved.includes(i));
  }

  finish(lessonId: string, now: string): boolean {
    const lesson = this.#lessons.find((l) => l.id === lessonId && l.status === 'ready');
    if (!lesson) throw lessonGone();
    if (this.openQuestion(lesson) !== undefined)
      throw new RuleError('Beantworte zuerst alle Fragen.', 'The lesson still has open questions.');
    if (lesson.progress.finished) return false;
    lesson.progress.finished = now;
    const event: LessonFinished = { type: 'LessonFinished', lessonId, topicId: lesson.topicId, title: lesson.title };
    this.raise(event);
    return true;
  }
}
