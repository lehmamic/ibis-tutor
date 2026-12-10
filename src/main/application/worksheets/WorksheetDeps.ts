// WorksheetDeps.ts – What the worksheet use cases need: the sheets and their files, what a sheet is made from
// (subjects, topics, goals and plan), the stars of a checked sheet, the job that checks a returned one, opening a
// PDF, the clock and the actor.
import type { IClock } from '../abstractions/IClock.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IFileOpener } from '../abstractions/IFiles.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IProgressRepository } from '../abstractions/IProgressRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { IWindow } from '../abstractions/IWindow.ts';
import type { IWorksheetFiles } from '../abstractions/IWorksheetFiles.ts';
import type { IWorksheetRepository } from '../abstractions/IWorksheetRepository.ts';

export type WorksheetDeps = {
  worksheets: IWorksheetRepository;
  files: IWorksheetFiles;
  opener: IFileOpener;
  window: IWindow;
  subjects: ISubjectRepository;
  topics: ITopicRepository;
  goals: IGoalRepository;
  progress: IProgressRepository;
  jobs: IJobRepository;
  clock: IClock;
  ids: IIdGenerator;
  actor: ICurrentActor;
};
