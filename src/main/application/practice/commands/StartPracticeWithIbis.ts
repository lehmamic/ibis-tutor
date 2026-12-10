import { z } from 'zod';

import type { PracticeStart } from '../../../../shared/contracts/inputs.ts';
import type { GoalBook } from '../../../domain/goals/GoalBook.ts';
import { KidError } from '../../../domain/KidError.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import { type ResolvedPracticeStart, resolvePracticeStart } from '../../../domain/practice/practiceStart.ts';
import { scopeEnough, scopeItems } from '../../../domain/topics/scope.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import type { PracticeContent, PracticeSubject } from '../../abstractions/IPracticeRecord.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId } from '../../schemas.ts';
import { scopeText } from '../../topics/scopeText.ts';
import { finishOpenPractice } from '../finishPractice.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';

const schema = z.object({
  kidId,
  subjectId: filledText(20),
  stepId: filledText(60),
  goalId: filledText(60),
  topicId: filledText(60),
  mode: z.enum(['learn', 'test']).optional(),
  wholeSubject: z.boolean().optional().default(false),
});
type Input = z.output<typeof schema>;

export type IbisPracticeStarted = {
  startedAt: string;
  mode: 'learn' | 'test';
  subject?: { id: string; name: string };
  step?: { id: string; title: string; kind: string; minutes: number; focus: string[] };
  goal?: { id: string; title: string };
  topicIds: string[];
  goalId?: string;
  topicsText: string;
  scopeText: string;
};

export const StartPracticeWithIbisCommand = defineCommand<IbisPracticeStarted>()('StartPracticeWithIbis', schema, {
  contentLock: () => true,
  profileLock: true,
});

const nothingToPractise = (names: string) =>
  `Zu «${names}» gibt es noch nichts zum Üben. Lass Ibis Übungen dazu machen, oder übe diesmal das ganze Fach.`;

export class StartPracticeWithIbisCommandHandler implements RequestHandler<Input, IbisPracticeStarted> {
  private readonly deps: PracticeDeps;

  constructor(deps: PracticeDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<IbisPracticeStarted> {
    const { kidId } = input;
    const [book, goals, content] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.record.read(kidId),
    ]);
    const start = resolvePracticeStart(input, { book, goals, subjects: content.subjects });
    const topics = book.list();
    this.refuseThinScope(start, topics, content);
    await finishOpenPractice(this.deps, kidId, 'ibis');
    const mode = input.mode ?? (start.step?.state.kind === 'practiceTest' ? 'test' : 'learn');
    const startedAt = this.deps.clock.now();
    const again: PracticeStart = {
      ...(input.subjectId ? { subjectId: input.subjectId } : {}),
      ...(input.stepId ? { stepId: input.stepId } : {}),
      ...(input.goalId ? { goalId: input.goalId } : {}),
      ...(input.topicId ? { topicId: input.topicId } : {}),
      ...(input.mode ? { mode: input.mode } : {}),
      ...(input.wholeSubject ? { wholeSubject: true } : {}),
    };
    this.deps.practices.start(
      Practice.withIbis(
        kidId,
        {
          mode,
          subjectId: start.subject?.id ?? null,
          topicIds: start.scope,
          startedAt,
          ...(start.step ? { stepId: start.step.id } : {}),
          ...(start.goalId ? { goalId: start.goalId } : {}),
        },
        { again },
      ),
    );
    return started(start, goals, topics, { startedAt, mode, wholeSubject: input.wholeSubject });
  }

  private refuseThinScope(
    start: ResolvedPracticeStart<PracticeSubject>,
    topics: TopicProps[],
    content: PracticeContent,
  ): void {
    const { subject, scope, step } = start;
    if (!scope.length || !subject) return;
    const count = <T extends { subject: string; topicId?: string }>(items: T[]) =>
      scopeItems(topics, subject.id, scope, items).length;
    const use = step?.state.kind === 'flashcards' ? 'flashcards' : 'screen';
    if (scopeEnough(use, count(content.tasks), count(content.words))) return;
    const names = scope
      .map((id) => topics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    throw new KidError(nothingToPractise(names));
  }
}

function started(
  start: ResolvedPracticeStart<PracticeSubject>,
  goals: GoalBook,
  topics: TopicProps[],
  facts: { startedAt: string; mode: 'learn' | 'test'; wholeSubject: boolean },
): IbisPracticeStarted {
  const { subject, step, goal, scope, goalId } = start;
  const goalStates = goals.goals.map((g) => g.state);
  return {
    startedAt: facts.startedAt,
    mode: facts.mode,
    ...(subject ? { subject: { id: subject.id, name: subject.name } } : {}),
    ...(step
      ? {
          step: {
            id: step.id,
            title: step.state.title,
            kind: step.state.kind,
            minutes: step.state.minutes,
            focus: [...step.state.focus],
          },
        }
      : {}),
    ...(goal && !facts.wholeSubject ? { goal: { id: goal.id, title: goal.title } } : {}),
    topicIds: scope,
    ...(goalId ? { goalId } : {}),
    topicsText: scopeText(topics, goalStates, { topicIds: scope }),
    scopeText: facts.wholeSubject ? 'the whole subject' : scopeText(topics, goalStates, { goalId, topicIds: scope }),
  };
}
