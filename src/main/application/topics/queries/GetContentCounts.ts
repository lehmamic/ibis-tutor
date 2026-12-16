import { z } from 'zod';

import type { ContentCount, ContentCountsView } from '../../../../shared/views/contentCounts.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetContentCountsQuery = defineQuery<ContentCountsView>()('GetContentCounts', schema);

export class GetContentCountsQueryHandler implements RequestHandler<Input, ContentCountsView> {
  private readonly deps: Pick<TopicDeps, 'content'>;

  constructor(deps: Pick<TopicDeps, 'content'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<ContentCountsView> {
    const { tasks, words } = await this.deps.content.read(kidId);
    const bySubject: Record<string, ContentCount> = {};
    const of = (subject: string) => (bySubject[subject] ??= { tasks: 0, words: 0 });
    for (const task of tasks) of(task.subject).tasks++;
    for (const word of words) of(word.subject).words++;
    return { tasks: tasks.length, words: words.length, bySubject };
  }
}
