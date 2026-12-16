import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AnswerLessonQuestionCommand } from '../../application/lessons/commands/AnswerLessonQuestion.ts';
import { FinishLessonCommand } from '../../application/lessons/commands/FinishLesson.ts';
import { NoticeLessonCommand } from '../../application/lessons/commands/NoticeLesson.ts';
import { PrintGlossaryCommand } from '../../application/lessons/commands/PrintGlossary.ts';
import { PrintReferenceCommand } from '../../application/lessons/commands/PrintReference.ts';
import { WithdrawLessonCommand } from '../../application/lessons/commands/WithdrawLesson.ts';
import { WithdrawReferenceCommand } from '../../application/lessons/commands/WithdrawReference.ts';
import { GetGlossaryPageQuery } from '../../application/lessons/queries/GetGlossaryPage.ts';
import { GetLessonQuery } from '../../application/lessons/queries/GetLesson.ts';
import { GetReferenceQuery } from '../../application/lessons/queries/GetReference.ts';
import { ListLessonsQuery } from '../../application/lessons/queries/ListLessons.ts';
import { ListReferencesQuery } from '../../application/lessons/queries/ListReferences.ts';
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
  register('references:list', (kidId, subjectId) =>
    mediator.send(ListReferencesQuery, { kidId: id(kidId), subjectId: String(subjectId) }),
  );
  register('references:get', (kidId, topicId, version) =>
    mediator.send(GetReferenceQuery, {
      kidId: id(kidId),
      topicId: String(topicId),
      ...(version === undefined || version === null ? {} : { version: Number(version) }),
    }),
  );
  register('references:print', (kidId, topicId) =>
    mediator.send(PrintReferenceCommand, { kidId: id(kidId), topicId: String(topicId) }),
  );
  register('references:withdraw', async (kidId, referenceId) => {
    const done = await mediator.send(WithdrawReferenceCommand, { kidId: id(kidId), referenceId: String(referenceId) });
    changed();
    return done;
  });
  register('glossary:page', (kidId, subjectId) =>
    mediator.send(GetGlossaryPageQuery, { kidId: id(kidId), subjectId: String(subjectId) }),
  );
  register('glossary:print', (kidId, subjectId) =>
    mediator.send(PrintGlossaryCommand, { kidId: id(kidId), subjectId: String(subjectId) }),
  );
}
