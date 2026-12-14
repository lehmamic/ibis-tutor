import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { ILearningStateRepository } from '../abstractions/ILearningStateRepository.ts';
import type { IPracticeRecord } from '../abstractions/IPracticeRecord.ts';
import type { IProgressRepository } from '../abstractions/IProgressRepository.ts';
import type { IRunningPractices } from '../abstractions/IRunningPractices.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type PracticeDeps = {
  practices: IRunningPractices;
  record: IPracticeRecord;
  sessions: ISessionRepository;
  learning: ILearningStateRepository;
  methods: MethodToolbox;
  progress: IProgressRepository;
  goals: IGoalRepository;
  topics: ITopicRepository;
  subjects: ISubjectRepository;
  clock: IClock;
};
