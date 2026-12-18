import { z } from 'zod';

import type { LessonFeedback } from '../../../../shared/views/lessons.ts';
import { withRules } from '../../../domain/content/pick.ts';
import { checkAnswer } from '../../../domain/practice/checkAnswer.ts';
import { RuleError } from '../../../domain/RuleError.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const ANSWER_LENGTH = 200;

const schema = z.object({
  kidId,
  lessonId: requiredText(40),
  block: z.number().int().min(0).max(100),
  answer: requiredText(ANSWER_LENGTH),
});
type Input = z.output<typeof schema>;

export const AnswerLessonQuestionCommand = defineCommand<LessonFeedback>()('AnswerLessonQuestion', schema);

export class AnswerLessonQuestionCommandHandler implements RequestHandler<Input, LessonFeedback> {
  private readonly deps: Pick<LessonDeps, 'lessons' | 'subjects'>;

  constructor(deps: Pick<LessonDeps, 'lessons' | 'subjects'>) {
    this.deps = deps;
  }

  async handle({ kidId, lessonId, block, answer }: Input): Promise<LessonFeedback> {
    const book = await this.deps.lessons.load(kidId);
    const lesson = book.ready(lessonId);
    const question = lesson.blocks[block];
    if (question?.type !== 'question')
      throw new RuleError('Diese Frage gibt es nicht.', 'Unknown question in this lesson.');
    const { kind, solutions, answerLang } = question;
    const languages = (await this.deps.subjects.read(kidId)).byId(lesson.subject)?.languages;
    const task = withRules(
      { kind, solutions, subject: lesson.subject, ...(answerLang ? { answerLang } : {}) },
      languages,
    );
    const correct = checkAnswer(task, answer).ok;
    book.answer(lessonId, block, correct);
    const open = book.openQuestion(book.ready(lessonId)) ?? null;
    return correct ? { correct, explain: question.explain, open } : { correct, open };
  }
}
