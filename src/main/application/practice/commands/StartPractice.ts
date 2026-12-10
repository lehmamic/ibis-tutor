// StartPractice.ts – The kid starts a practice alone on the Practice page: mixed exercises or the flashcards, for a
// plan step, a learning goal, a topic or the whole subject. The tasks are chosen here, in the scope of what was asked
// (shared/topics.ts, practiceScope), never by the window: mixed takes ROUND tasks around the subject's level, the
// flashcards the FLASHCARDS words that are due. A practice alone that was still running is saved first, once the new
// one passed its checks. Returns the first screen; null when the scope has nothing to practise.
import { z } from 'zod';

import { daysBetween } from '../../../../shared/contracts/dates.ts';
import type { PracticeView } from '../../../../shared/views/practice.ts';
import { practiceScope, scopeItems } from '../../../../shared/views/topics.ts';
import { KidError } from '../../../domain/KidError.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../../domain/practice/types.ts';
import { dueWords } from '../../../domain/progress/flashcards.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { pickTasks, wordTask } from '../../content/pick.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { finishPractice } from '../finishPractice.ts';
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
  // The kid chose the whole subject this once, because the scope has too little for this way.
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
    const { kidId, subjectId, mode } = input;
    const [book, goals, before] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.practices.load(kidId, 'alone'),
    ]);
    const topics = book.list();
    let content = await this.deps.record.read(kidId);
    const known = content.subjects.find((s) => s.id === subjectId);
    if (!known) throw new KidError('Dieses Fach gibt es nicht mehr. Lade die Seite neu.');
    const step = input.stepId ? goals.step(input.stepId) : undefined;
    if (input.stepId && step?.state.subject !== subjectId)
      throw new KidError('Diesen Schritt gibt es nicht mehr. Lade die Seite neu.');
    const goal = !step && input.goalId ? goals.goal(input.goalId) : undefined;
    if (!step && input.goalId && (!goal?.isActive || goal.subject !== subjectId))
      throw new KidError('Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.');
    const topic = !step && !goal && input.topicId ? book.canonical(input.topicId) : undefined;
    if (!step && !goal && input.topicId && topic?.subject !== subjectId)
      throw new KidError('Dieses Thema gibt es nicht mehr. Lade die Seite neu.');
    const scope = input.wholeSubject
      ? []
      : step
        ? practiceScope(topics, step.state, goals.goal(step.goalId)?.state)
        : topic
          ? [topic.id]
          : goal
            ? practiceScope(topics, undefined, goal.state)
            : [];
    if (before && !before.isDone) {
      await finishPractice(this.deps, before);
      content = await this.deps.record.read(kidId); // the finish moves the level and the flashcards
    }
    const subject = content.subjects.find((s) => s.id === subjectId) ?? known;
    const today = this.deps.clock.today();
    const tasks: PracticeTask[] =
      mode === 'flashcards'
        ? dueWords(
            scopeItems(topics, subject.id, scope, content.words),
            content.cards,
            today,
            FLASHCARDS,
            daysBetween,
          ).map(wordTask)
        : pickTasks(scopeItems(topics, subject.id, scope, content.tasks), subject.level, ROUND);
    if (!tasks.length) return null;
    const practice = Practice.alone(
      kidId,
      {
        mode,
        subjectId: subject.id,
        topicIds: scope,
        startedAt: this.deps.clock.now(),
        ...(step ? { stepId: step.id } : {}),
        ...(!input.wholeSubject && (step?.goalId ?? goal?.id) ? { goalId: step?.goalId ?? goal!.id } : {}),
      },
      tasks,
      subject.level,
    );
    this.deps.practices.start(practice);
    return practiceView(practice);
  }
}
