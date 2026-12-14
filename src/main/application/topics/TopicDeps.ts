import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { ILearningStateRepository } from '../abstractions/ILearningStateRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IRunningPractices } from '../abstractions/IRunningPractices.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { IWorksheetRepository } from '../abstractions/IWorksheetRepository.ts';

export type TopicDeps = {
  topics: ITopicRepository;
  goals: IGoalRepository;
  content: IContentRepository;
  learning: Pick<ILearningStateRepository, 'read'>;
  methods: MethodToolbox;
  worksheets: Pick<IWorksheetRepository, 'listOpen'>;
  practices: Pick<IRunningPractices, 'peek'>;
  sessions: Pick<ISessionRepository, 'recent'>;
  materials: IMaterialRepository;
  jobs: IJobRepository;
  subjects: Pick<ISubjectRepository, 'exists' | 'read'>;
  clock: IClock;
  ids: IIdGenerator;
};
