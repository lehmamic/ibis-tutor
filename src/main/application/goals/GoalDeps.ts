// GoalDeps.ts – What the goal use cases need from outside.
import type { IClock } from "../abstractions/IClock.ts";
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { IGoalRepository } from "../abstractions/IGoalRepository.ts";
import type { IIdGenerator } from "../abstractions/IIdGenerator.ts";
import type { IPlanSettings } from "../abstractions/IPlanSettings.ts";
import type { ISubjectCatalog } from "../abstractions/ISubjectCatalog.ts";
import type { ITopicRepository } from "../abstractions/ITopicRepository.ts";

export type GoalDeps = {
  goals: IGoalRepository;
  topics: ITopicRepository;
  subjects: ISubjectCatalog;
  planSettings: IPlanSettings;
  clock: IClock;
  ids: IIdGenerator;
  actor: ICurrentActor;
};
