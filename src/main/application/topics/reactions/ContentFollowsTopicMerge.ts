// ContentFollowsTopicMerge.ts – A topic went into another one: its inbox jobs, words and tasks take the id of the
// topic it went into. Content is no aggregate yet, so this runs after topics and goals are saved; what still holds
// the old id (a running job, an open practice, a worksheet, or content when this fails) finds the new topic through
// the pointer.
import type { TopicMerged } from "../../../domain/topics/events.ts";
import type { IDomainEventReaction } from "../../abstractions/IDomainEventReaction.ts";
import type { ITopicContent } from "../../abstractions/ITopicContent.ts";

export class ContentFollowsTopicMerge implements IDomainEventReaction<TopicMerged> {
  readonly type = "TopicMerged";
  readonly afterCommit = true;
  private readonly content: ITopicContent;

  constructor(content: ITopicContent) {
    this.content = content;
  }

  async react(kidId: string, event: TopicMerged): Promise<void> {
    await this.content.retag(kidId, { topics: [event.fromId] }, event.intoId);
  }
}
