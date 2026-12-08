// GoalsFollowTopicMerge.ts – A topic went into another one: learning goals and plan steps take the id of the topic it
// went into, in the same command.
import type { TopicMerged } from "../../../domain/topics/events.ts";
import type { IDomainEventReaction } from "../../abstractions/IDomainEventReaction.ts";
import type { IGoalRepository } from "../../abstractions/IGoalRepository.ts";

export class GoalsFollowTopicMerge implements IDomainEventReaction<TopicMerged> {
  readonly type = "TopicMerged";
  private readonly goals: IGoalRepository;

  constructor(goals: IGoalRepository) {
    this.goals = goals;
  }

  async react(kidId: string, event: TopicMerged): Promise<void> {
    (await this.goals.load(kidId)).followTopicMerge(event.fromId, event.intoId);
  }
}
