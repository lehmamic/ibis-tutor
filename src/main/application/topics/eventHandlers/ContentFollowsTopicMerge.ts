import type { TopicMerged } from '../../../domain/topics/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { ITopicContent } from '../../abstractions/ITopicContent.ts';

export class ContentFollowsTopicMerge implements IDomainEventHandler<TopicMerged> {
  readonly type = 'TopicMerged';
  // Why after commit: content is no aggregate yet; what still holds the old id (or content when this fails) finds
  // the new topic through the pointer.
  readonly afterCommit = true;
  private readonly content: ITopicContent;

  constructor(content: ITopicContent) {
    this.content = content;
  }

  async handle(kidId: string, event: TopicMerged): Promise<void> {
    await this.content.retag(kidId, { topics: [event.fromId] }, event.intoId);
  }
}
