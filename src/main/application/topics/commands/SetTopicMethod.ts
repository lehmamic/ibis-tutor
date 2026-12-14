import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';
import { topicId } from '../topicId.ts';

const schema = z.object({ kidId, topicId, method: requiredText(40) });
type Input = z.output<typeof schema>;

export const SetTopicMethodCommand = defineCommand<TopicProps>()('SetTopicMethod', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class SetTopicMethodCommandHandler implements RequestHandler<Input, TopicProps> {
  private readonly deps: Pick<TopicDeps, 'topics' | 'methods'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'methods'>) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, method }: Input): Promise<TopicProps> {
    const chosen = this.deps.methods.list().find((m) => m.id === method);
    if (!chosen) throw new KidError('Diese Lernmethode gibt es nicht.');
    const book = await this.deps.topics.load(kidId);
    return { ...book.setMethod(topicId, chosen).state };
  }
}
