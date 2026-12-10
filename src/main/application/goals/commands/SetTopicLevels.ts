import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { rateTopicLevels, type TopicLevels } from '../topicLevels.ts';

const schema = z.object({ kidId, goalId: text(60), levels: z.record(z.string(), z.unknown()).catch({}) });
type Input = z.output<typeof schema>;

export const SetTopicLevelsCommand = defineCommand<TopicLevels>()('SetTopicLevels', schema);

export class SetTopicLevelsCommandHandler implements RequestHandler<Input, TopicLevels> {
  private readonly deps: GoalDeps;

  constructor(deps: GoalDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<TopicLevels> {
    return rateTopicLevels(this.deps, input.kidId, input.goalId, input.levels);
  }
}
