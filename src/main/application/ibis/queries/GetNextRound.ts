import { z } from 'zod';

import { choseNothing, choseTopicAlone } from '../../../domain/practice/practiceArea.ts';
import { sheetAsked, sheetSize } from '../../../domain/worksheets/sheetSize.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnerFacts } from '../../methods/learnerFacts.ts';
import { MAX_ROUND, nextRound, type PlannedRound, plannedRound } from '../../methods/nextRound.ts';
import { type AreaUse, defaultArea } from '../../practice/defaultArea.ts';
import { kidId, token } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { findSubject } from '../library.ts';
import { germanOf, type ListedRound, roundListing } from '../roundListing.ts';

export const PLANNED_MINUTES = 120;

export const nextRoundArgs = {
  subjectId: z.string(),
  stepId: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  wholeSubject: z.boolean().optional(),
  minutes: z.number().int().min(1).max(PLANNED_MINUTES).optional(),
  limit: z.number().int().min(1).max(MAX_ROUND).optional(),
  test: z.boolean().optional(),
  for: z.enum(['practice', 'sheet']).default('practice'),
};

type RoundFor = z.output<(typeof nextRoundArgs)['for']>;

// Why: the list must match the round that is really built, so it takes the area use and mix of what follows it.
const ROUND_FOR: Record<RoundFor, { use: AreaUse; mixesTopic: boolean }> = {
  practice: { use: 'ibis', mixesTopic: true },
  sheet: { use: 'sheet', mixesTopic: false },
};

const schema = z.object({ kidId, token: token.optional(), ...nextRoundArgs });
type Input = z.output<typeof schema>;

export const GetNextRoundQuery = defineQuery<ListedRound>()('GetNextRound', schema);

export class GetNextRoundQueryHandler implements RequestHandler<Input, ListedRound> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, limit, minutes, test, for: roundFor, ...asked }: Input): Promise<ListedRound> {
    const { use, mixesTopic } = ROUND_FOR[roundFor];
    const [content, book, goals] = await Promise.all([
      this.deps.record.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
    ]);
    const subject = findSubject(content, subjectId).id;
    const area = choseNothing(asked) ? await defaultArea(this.deps, kidId, subject, use, content) : undefined;
    const ask = { ...asked, ...area };
    const scope = await scopeFor(this.deps, kidId, subject, ask);
    const topics = book.list();
    const step = ask.stepId ? goals.step(ask.stepId)?.state : undefined;
    const plan = await this.deps.planSettings.read(kidId);
    const time = minutes ?? step?.minutes ?? plan.maxMinutes;
    const planned: PlannedRound =
      roundFor === 'sheet'
        ? { minutes: time, items: sheetSize(plan.amounts, sheetAsked(step, { test, minutes })) }
        : plannedRound(
            { topics, content },
            { subjectId: subject, scope, step },
            { minutes: time, amounts: plan.amounts },
          );
    const round = nextRound(
      {
        methods: this.deps.methods,
        topics,
        content,
        states: content.states,
        today: this.deps.clock.today(),
        ...(await learnerFacts(this.deps, kidId, topics, { content, subjects: content.subjects })),
      },
      {
        subjectId: subject,
        scope,
        step,
        count: limit ?? planned.items,
        topicAlone: mixesTopic && choseTopicAlone(ask),
        forPaper: roundFor === 'sheet',
      },
    );
    return { ...roundListing(round, germanOf(content.words), area), planned };
  }
}
