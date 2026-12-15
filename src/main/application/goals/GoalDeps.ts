import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IDayTimesRepository } from '../abstractions/IDayTimesRepository.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { ILearningStateRepository } from '../abstractions/ILearningStateRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IPlanSettings } from '../abstractions/IPlanSettings.ts';
import type { ISubjectCatalog } from '../abstractions/ISubjectCatalog.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type GoalDeps = {
  goals: IGoalRepository;
  topics: ITopicRepository;
  subjects: ISubjectCatalog;
  content: Pick<IContentRepository, 'read'>;
  learning: Pick<ILearningStateRepository, 'read'>;
  methods: MethodToolbox;
  materials: Pick<IMaterialRepository, 'list'>;
  jobs: Pick<IJobRepository, 'readAll'>;
  planSettings: IPlanSettings;
  days: IDayTimesRepository;
  clock: IClock;
  ids: IIdGenerator;
  actor: ICurrentActor;
};
