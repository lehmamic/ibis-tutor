import { z } from 'zod';

import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';
import { topicId } from '../topicId.ts';

const schema = z.object({ kidId, topicId, intoId: topicId });
type Input = z.output<typeof schema>;

export type MergedTopics = { from: TopicProps; into: TopicProps };

export const MergeTopicsCommand = defineCommand<MergedTopics>()('MergeTopics', schema, { contentLock: () => true });

export class MergeTopicsCommandHandler implements RequestHandler<Input, MergedTopics> {
  private readonly deps: Pick<TopicDeps, 'topics'>;

  constructor(deps: Pick<TopicDeps, 'topics'>) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, intoId }: Input): Promise<MergedTopics> {
    const book = await this.deps.topics.load(kidId);
    const { from, into } = book.merge(topicId, intoId);
    return { from: { ...from.state }, into: { ...into.state } };
  }
}
