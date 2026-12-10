import type { IClock } from '../abstractions/IClock.ts';
import type { IFlashcardRepository } from '../abstractions/IFlashcardRepository.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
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
  flashcards: IFlashcardRepository;
  progress: IProgressRepository;
  goals: IGoalRepository;
  topics: ITopicRepository;
  subjects: ISubjectRepository;
  clock: IClock;
};
