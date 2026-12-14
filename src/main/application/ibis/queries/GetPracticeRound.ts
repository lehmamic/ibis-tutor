import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { DEFAULT_ROUND, MAX_ROUND, nextRound, statesDuring } from '../../methods/nextRound.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { germanOf, type ListedRoundItem, roundListing } from '../roundListing.ts';
import { practiceSubject, runningPractice } from '../runningPractice.ts';

export const practiceRoundArgs = { limit: z.number().int().min(1).max(MAX_ROUND).default(DEFAULT_ROUND) };

const schema = z.object({ kidId, token, args: z.object(practiceRoundArgs) });
type Input = z.output<typeof schema>;

export const GetPracticeRoundQuery = defineQuery<ListedRoundItem[]>()('GetPracticeRound', schema);

export class GetPracticeRoundQueryHandler implements RequestHandler<Input, ListedRoundItem[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<ListedRoundItem[]> {
    const { practice } = await runningPractice(this.deps, token, kidId);
    const subject = await practiceSubject(this.deps, kidId, practice);
    const [content, book, goals] = await Promise.all([
      this.deps.record.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
    ]);
    const { stepId } = practice.info;
    const saved = {
      methods: this.deps.methods,
      topics: book.list(),
      content,
      states: content.states,
      today: this.deps.clock.today(),
    };
    const round = nextRound(
      { ...saved, states: statesDuring(saved, practice) },
      {
        subjectId: subject.id,
        scope: practice.scope,
        step: stepId ? goals.step(stepId)?.state : undefined,
        count: args.limit,
        recent: practice.recentItems,
      },
    );
    // Why in a query: see ListPracticeTasks.
    practice.markListed(round.map((item) => item.id));
    return roundListing(round, germanOf(content.words));
  }
}
