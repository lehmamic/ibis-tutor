import type { IAppMode } from '../abstractions/IAppMode.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IKidStore } from '../abstractions/IKidStore.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { ITopicUsage } from '../abstractions/ITopicUsage.ts';

export type JobDeps = {
  kids: Pick<IKidStore, 'exists'>;
  jobs: IJobRepository;
  content: IContentRepository;
  usage: ITopicUsage;
  subjects: ISubjectRepository;
  topics: ITopicRepository;
  goals: IGoalRepository;
  materials: Pick<IMaterialRepository, 'list'>;
  profiles: Pick<IProfileRepository, 'read'>;
  sessions: Pick<ISessionRepository, 'recent'>;
  mode: IAppMode;
  clock: IClock;
  ids: IIdGenerator;
};
