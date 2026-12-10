import type { IClock } from '../abstractions/IClock.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IJobs } from '../abstractions/IJobs.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IMaterialStore } from '../abstractions/IMaterialStore.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicContent } from '../abstractions/ITopicContent.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type MaterialDeps = {
  materials: IMaterialRepository;
  material: IMaterialStore;
  jobs: IJobRepository;
  runner: Pick<IJobs, 'inbox'>;
  subjects: ISubjectRepository;
  topics: ITopicRepository;
  topicContent: ITopicContent;
  goals: IGoalRepository;
  clock: IClock;
  ids: IIdGenerator;
  actor: ICurrentActor;
};
