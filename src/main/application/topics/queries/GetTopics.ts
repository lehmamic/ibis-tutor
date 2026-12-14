import { z } from 'zod';

import type { TopicsView } from '../../../../shared/views/topics.ts';
import { liveTopics } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetTopicsQuery = defineQuery<TopicsView>()('GetTopics', schema);

export class GetTopicsQueryHandler implements RequestHandler<Input, TopicsView> {
  private readonly deps: Pick<TopicDeps, 'topics' | 'methods'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'methods'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<TopicsView> {
    const all = (await this.deps.topics.read(kidId)).list();
    const liveId: Record<string, string> = {};
    for (const t of all) {
      const live = canonical(all, t.id);
      if (live) liveId[t.id] = live.id;
    }
    return { all, live: liveTopics(all), liveId, methods: this.deps.methods.list() };
  }
}
