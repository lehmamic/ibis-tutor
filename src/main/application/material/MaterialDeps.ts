import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IMaterialStore } from '../abstractions/IMaterialStore.ts';
import type { IRunningPractices } from '../abstractions/IRunningPractices.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { IWorksheetRepository } from '../abstractions/IWorksheetRepository.ts';

export type MaterialDeps = {
  materials: IMaterialRepository;
  material: IMaterialStore;
  jobs: IJobRepository;
  subjects: ISubjectRepository;
  topics: ITopicRepository;
  content: IContentRepository;
  worksheets: Pick<IWorksheetRepository, 'listOpen'>;
  practices: Pick<IRunningPractices, 'peek'>;
  goals: IGoalRepository;
  sessions: Pick<ISessionRepository, 'recent' | 'subjectsWithSessions'>;
  clock: IClock;
  ids: IIdGenerator;
  actor: ICurrentActor;
};
