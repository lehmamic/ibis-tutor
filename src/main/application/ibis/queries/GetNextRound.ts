import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { DEFAULT_ROUND, MAX_ROUND, nextRound } from '../../methods/nextRound.ts';
import { kidId, token } from '../../schemas.ts';
import { scopeFor } from '../../topics/scopeFor.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { findSubject } from '../library.ts';
import { germanOf, type ListedRoundItem, roundListing } from '../roundListing.ts';

export const nextRoundArgs = {
  subjectId: z.string(),
  stepId: z.string().optional(),
  goalId: z.string().optional(),
  topicId: z.string().optional(),
  wholeSubject: z.boolean().optional(),
  limit: z.number().int().min(1).max(MAX_ROUND).default(DEFAULT_ROUND),
};

const schema = z.object({ kidId, token: token.optional(), ...nextRoundArgs });
type Input = z.output<typeof schema>;

export const GetNextRoundQuery = defineQuery<ListedRoundItem[]>()('GetNextRound', schema);

export class GetNextRoundQueryHandler implements RequestHandler<Input, ListedRoundItem[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, stepId, goalId, topicId, wholeSubject, limit }: Input): Promise<ListedRoundItem[]> {
    const scope = await scopeFor(this.deps, kidId, subjectId, { stepId, goalId, topicId, wholeSubject });
    const [content, book, goals] = await Promise.all([
      this.deps.record.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
    ]);
    const round = nextRound(
      {
        methods: this.deps.methods,
        topics: book.list(),
        content,
        states: content.states,
        today: this.deps.clock.today(),
      },
      {
        subjectId: findSubject(content, subjectId).id,
        scope,
        step: stepId ? goals.step(stepId)?.state : undefined,
        count: limit,
      },
    );
    return roundListing(round, germanOf(content.words));
  }
}
