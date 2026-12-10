import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { ISubjectCatalog } from '../abstractions/ISubjectCatalog.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { ITopicUsage } from '../abstractions/ITopicUsage.ts';

export type TopicDeps = {
  topics: ITopicRepository;
  goals: IGoalRepository;
  content: IContentRepository;
  usage: ITopicUsage;
  materials: IMaterialRepository;
  jobs: IJobRepository;
  subjects: ISubjectCatalog;
  clock: IClock;
  ids: IIdGenerator;
};
