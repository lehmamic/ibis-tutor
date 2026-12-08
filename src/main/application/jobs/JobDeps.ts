// JobDeps.ts – What the job use cases need from outside.
import type { IAppMode } from "../abstractions/IAppMode.ts";
import type { IClock } from "../abstractions/IClock.ts";
import type { IGoalRepository } from "../abstractions/IGoalRepository.ts";
import type { IIdGenerator } from "../abstractions/IIdGenerator.ts";
import type { IJobContent } from "../abstractions/IJobContent.ts";
import type { IJobRepository } from "../abstractions/IJobRepository.ts";
import type { ITopicContent } from "../abstractions/ITopicContent.ts";
import type { ITopicRepository } from "../abstractions/ITopicRepository.ts";

export type JobDeps = {
  jobs: IJobRepository;
  content: IJobContent;
  topics: ITopicRepository;
  topicContent: ITopicContent;
  goals: IGoalRepository;
  mode: IAppMode;
  clock: IClock;
  ids: IIdGenerator;
};
