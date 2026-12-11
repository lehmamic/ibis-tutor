import { z } from 'zod';

import type { PracticeScope } from '../../../domain/topics/types.ts';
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

export const GetPracticeScopeQuery = defineQuery<PracticeScope | undefined>()('GetPracticeScope', schema);

export class GetPracticeScopeQueryHandler implements RequestHandler<Input, PracticeScope | undefined> {
  private readonly deps: Pick<TopicDeps, 'topics' | 'goals'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'goals'>) {
    this.deps = deps;
  }

  handle({ kidId, subjectId, stepId, topicId, goalId }: Input): Promise<PracticeScope | undefined> {
    return scopeFor(this.deps, kidId, subjectId, { stepId, topicId, goalId });
  }
}
