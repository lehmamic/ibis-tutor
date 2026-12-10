// AddTopic.ts – The kid adds a topic on the subject page. Its name must be new in the subject.
import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { cleanName, NAME_NEEDED } from '../../../domain/topics/Topic.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';

const schema = z.object({ kidId, subjectId: text(20), name: text(40) });
type Input = z.output<typeof schema>;

export const AddTopicCommand = defineCommand<TopicProps>()('AddTopic', schema, { contentLock: () => true });

export class AddTopicCommandHandler implements RequestHandler<Input, TopicProps> {
  private readonly deps: TopicDeps;

  constructor(deps: TopicDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, name }: Input): Promise<TopicProps> {
    if (!cleanName(name)) throw new KidError(NAME_NEEDED);
    if (!(await this.deps.subjects.exists(kidId, subjectId)))
      throw new KidError('Dieses Fach gibt es nicht mehr. Lade die Seite neu.');
    const book = await this.deps.topics.load(kidId);
    return { ...book.add(subjectId, name, { id: this.deps.ids.newId('tp'), created: this.deps.clock.now() }).state };
  }
}
