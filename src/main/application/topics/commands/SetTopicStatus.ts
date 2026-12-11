import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, oneOf } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';
import { topicId } from '../topicId.ts';

const schema = z.object({ kidId, topicId, status: oneOf(['active', 'done']) });
type Input = z.output<typeof schema>;

export const SetTopicStatusCommand = defineCommand<TopicProps>()('SetTopicStatus', schema, { contentLock: () => true });

export class SetTopicStatusCommandHandler implements RequestHandler<Input, TopicProps> {
  private readonly deps: Pick<TopicDeps, 'topics'>;

  constructor(deps: Pick<TopicDeps, 'topics'>) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, status }: Input): Promise<TopicProps> {
    if (!status) throw new KidError('Ein Thema ist «aktuell» oder «abgeschlossen».');
    const book = await this.deps.topics.load(kidId);
    return { ...book.setStatus(topicId, status).state };
  }
}
