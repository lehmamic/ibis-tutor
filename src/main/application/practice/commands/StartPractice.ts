import { z } from 'zod';

import { daysBetween } from '../../../../shared/contracts/dates.ts';
import type { PracticeView } from '../../../../shared/views/practice.ts';
import { pickTasks, wordTask } from '../../../domain/content/pick.ts';
import { KidError } from '../../../domain/KidError.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import { resolvePracticeStart, SUBJECT_GONE } from '../../../domain/practice/practiceStart.ts';
import type { PracticeTask } from '../../../domain/practice/types.ts';
import { dueWords } from '../../../domain/progress/flashcards.ts';
import { scopeItems } from '../../../domain/topics/scope.ts';
import type { PracticeContent } from '../../abstractions/IPracticeRecord.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { finishOpenPractice } from '../finishPractice.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { practiceView } from '../view.ts';

export const ROUND = 8;
export const FLASHCARDS = 10;

const schema = z.object({
  kidId,
  subjectId: text(20),
  mode: z.enum(['mixed', 'flashcards']),
  stepId: filledText(60),
  goalId: filledText(60),
  topicId: filledText(60),
  wholeSubject: z.boolean().optional().default(false),
});
type Input = z.output<typeof schema>;

export const StartPracticeCommand = defineCommand<PracticeView | null>()('StartPractice', schema, {
  contentLock: () => true,
  profileLock: true,
});

export class StartPracticeCommandHandler implements RequestHandler<Input, PracticeView | null> {
  private readonly deps: PracticeDeps;

  constructor(deps: PracticeDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<PracticeView | null> {
    const { kidId, mode } = input;
    const [book, goals, content] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.record.read(kidId),
    ]);
    const start = resolvePracticeStart(input, { book, goals, subjects: content.subjects });
    if (!start.subject) throw new KidError(SUBJECT_GONE);
    const { scope, step } = start;
    const finished = await finishOpenPractice(this.deps, kidId, 'alone');
    const fresh = finished ? await this.afterFinish(kidId, content) : content;
    const subject = fresh.subjects.find((s) => s.id === start.subject!.id) ?? start.subject;
    const topics = book.list();
    const today = this.deps.clock.today();
    const tasks: PracticeTask[] =
      mode === 'flashcards'
        ? dueWords(
            scopeItems(topics, subject.id, scope, fresh.words, 'word'),
            fresh.cards,
            today,
            FLASHCARDS,
            daysBetween,
          ).map(wordTask)
        : pickTasks(scopeItems(topics, subject.id, scope, fresh.tasks, 'task'), subject.level, ROUND);
    if (!tasks.length) return null;
    const practice = Practice.alone(
      kidId,
      {
        mode,
        subjectId: subject.id,
        ...scope,
        startedAt: this.deps.clock.now(),
        ...(step ? { stepId: step.id } : {}),
        ...(start.goalId ? { goalId: start.goalId } : {}),
      },
      tasks,
      subject.level,
    );
    this.deps.practices.start(practice);
    return practiceView(practice);
  }

  // Why load: the finish only staged the new level and flashcards in the unit of work, a read sees the old files.
  private async afterFinish(kidId: string, content: PracticeContent): Promise<PracticeContent> {
    const [deck, subjects] = await Promise.all([this.deps.flashcards.load(kidId), this.deps.subjects.load(kidId)]);
    return { ...content, subjects: subjects.list(), cards: deck.cards };
  }
}
