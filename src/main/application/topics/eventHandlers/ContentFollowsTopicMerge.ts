// ContentFollowsTopicMerge.ts – A topic went into another one: its inbox jobs, words and tasks take the id of the
// topic it went into. Content is no aggregate yet, so this runs after topics and goals are saved; what still holds
// the old id (a running job, an open practice, a worksheet, or content when this fails) finds the new topic through
// the pointer.
import type { TopicMerged } from '../../../domain/topics/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { ITopicContent } from '../../abstractions/ITopicContent.ts';

export class ContentFollowsTopicMerge implements IDomainEventHandler<TopicMerged> {
  readonly type = 'TopicMerged';
  readonly afterCommit = true;
  private readonly content: ITopicContent;

  constructor(content: ITopicContent) {
    this.content = content;
  }

  async handle(kidId: string, event: TopicMerged): Promise<void> {
    await this.content.retag(kidId, { topics: [event.fromId] }, event.intoId);
  }
}
