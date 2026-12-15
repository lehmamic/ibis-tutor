import { z } from 'zod';

import type { PracticeView } from '../../../../shared/views/practice.ts';
import { KidError } from '../../../domain/KidError.ts';
import { Practice } from '../../../domain/practice/Practice.ts';
import { choseNothing } from '../../../domain/practice/practiceArea.ts';
import { resolvePracticeStart, SUBJECT_GONE } from '../../../domain/practice/practiceStart.ts';
import type { PracticeContent } from '../../abstractions/IPracticeRecord.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnerFacts } from '../../methods/learnerFacts.ts';
import { nextRound, plannedRound } from '../../methods/nextRound.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { defaultArea } from '../defaultArea.ts';
import { finishOpenPractice } from '../finishPractice.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { practiceView } from '../view.ts';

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
    const area =
      input.subjectId && choseNothing(input)
        ? await defaultArea(this.deps, kidId, input.subjectId, mode === 'flashcards' ? 'flashcards' : 'alone', content)
        : undefined;
    const start = resolvePracticeStart({ ...input, ...area }, { book, goals, subjects: content.subjects });
    if (!start.subject) throw new KidError(SUBJECT_GONE);
    const { scope, step } = start;
    const finished = await finishOpenPractice(this.deps, kidId, 'alone');
    const fresh = finished ? await this.afterFinish(kidId, content) : content;
    const { subject } = start;
    const topics = book.list();
    const only = mode === 'flashcards' ? 'word' : 'task';
    const { maxMinutes, amounts } = await this.deps.planSettings.read(kidId);
    const planned = plannedRound(
      { topics, content: fresh },
      { subjectId: subject.id, scope, step: step?.state, only },
      { minutes: step?.state.minutes ?? maxMinutes, amounts },
    );
    const { items: round } = nextRound(
      {
        methods: this.deps.methods,
        topics,
        content: fresh,
        states: fresh.states,
        today: this.deps.clock.today(),
        ...(await learnerFacts(this.deps, kidId, topics, { content: fresh, subjects: fresh.subjects })),
      },
      {
        subjectId: subject.id,
        scope,
        step: step?.state,
        only,
        count: planned.items,
        topicAlone: !!start.topic && !step && !start.goalId && !input.wholeSubject,
      },
    );
    if (!round.length) return null;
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
      round.map((item) => item.task),
    );
    this.deps.practices.start(practice);
    return practiceView(practice);
  }

  // Why load: the finish only staged the new learning states in the unit of work, a read sees the old file.
  private async afterFinish(kidId: string, content: PracticeContent): Promise<PracticeContent> {
    return { ...content, states: (await this.deps.learning.load(kidId)).states };
  }
}
