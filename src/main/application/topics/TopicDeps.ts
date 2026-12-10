// TopicDeps.ts – What the topic use cases need from outside.
import type { IClock } from '../abstractions/IClock.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { ISubjectCatalog } from '../abstractions/ISubjectCatalog.ts';
import type { ITopicContent } from '../abstractions/ITopicContent.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type TopicDeps = {
  topics: ITopicRepository;
  goals: IGoalRepository;
  content: ITopicContent;
  subjects: ISubjectCatalog;
  clock: IClock;
  ids: IIdGenerator;
};
