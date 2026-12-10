// GetPracticeScope.ts – The scope of a practice, a sheet or a list for Ibis (scopeFor.ts): a plan step's topic, else its
// goal's topics; one topic; a goal's topics. [] or undefined is the whole subject.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { scopeFor } from '../scopeFor.ts';
import type { TopicDeps } from '../TopicDeps.ts';

const schema = z.object({
  kidId,
  subjectId: text(20),
  stepId: filledText(60),
  topicId: filledText(60),
  goalId: filledText(60),
});
type Input = z.output<typeof schema>;

export const GetPracticeScopeQuery = defineQuery<string[] | undefined>()('GetPracticeScope', schema);

export class GetPracticeScopeQueryHandler implements RequestHandler<Input, string[] | undefined> {
  private readonly deps: Pick<TopicDeps, 'topics' | 'goals'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'goals'>) {
    this.deps = deps;
  }

  handle({ kidId, subjectId, stepId, topicId, goalId }: Input): Promise<string[] | undefined> {
    return scopeFor(this.deps, kidId, subjectId, { stepId, topicId, goalId });
  }
}
