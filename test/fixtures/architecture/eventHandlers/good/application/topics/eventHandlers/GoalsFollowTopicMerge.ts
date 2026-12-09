import type { IDomainEventHandler } from "../../../../../../../../src/main/application/abstractions/IDomainEventHandler.ts";
import type { TopicMerged } from "../../../../../../../../src/main/domain/topics/events.ts";

export class GoalsFollowTopicMerge implements IDomainEventHandler<TopicMerged> {
  readonly type = "TopicMerged";

  async handle(): Promise<void> {}
}
