import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AnswerLessonQuestionCommand } from '../../application/lessons/commands/AnswerLessonQuestion.ts';
import { FinishLessonCommand } from '../../application/lessons/commands/FinishLesson.ts';
import { NoticeLessonCommand } from '../../application/lessons/commands/NoticeLesson.ts';
import { WithdrawLessonCommand } from '../../application/lessons/commands/WithdrawLesson.ts';
import { GetLessonQuery } from '../../application/lessons/queries/GetLesson.ts';
import { ListLessonsQuery } from '../../application/lessons/queries/ListLessons.ts';
import { id, type Register } from './channels.ts';

export function registerLessonChannels(register: Register, mediator: Mediator, changed: () => void): void {
  register('lessons:list', (kidId, topicId) =>
    mediator.send(ListLessonsQuery, { kidId: id(kidId), topicId: String(topicId) }),
  );
  register('lessons:get', (kidId, lessonId) =>
    mediator.send(GetLessonQuery, { kidId: id(kidId), lessonId: String(lessonId) }),
  );
  register('lessons:answer', (kidId, lessonId, block, answer) =>
    mediator.send(AnswerLessonQuestionCommand, {
      kidId: id(kidId),
      lessonId: String(lessonId),
      block: Number(block),
      answer: String(answer ?? ''),
    }),
  );
  register('lessons:finish', (kidId, lessonId) =>
    mediator.send(FinishLessonCommand, { kidId: id(kidId), lessonId: String(lessonId) }),
  );
  register('lessons:withdraw', async (kidId, lessonId) => {
    const done = await mediator.send(WithdrawLessonCommand, { kidId: id(kidId), lessonId: String(lessonId) });
    changed();
    return done;
  });
  register('lessons:notice', async (kidId, jobId) => {
    const done = await mediator.send(NoticeLessonCommand, { kidId: id(kidId), jobId: String(jobId) });
    changed();
    return done;
  });
}
