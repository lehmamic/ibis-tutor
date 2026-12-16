import type { IAfterCommit } from '../abstractions/IAfterCommit.ts';
import type { IDayTimesRepository } from '../abstractions/IDayTimesRepository.ts';
import type { IIbisEvents } from '../abstractions/IIbisEvents.ts';
import type { IIbisSessions } from '../abstractions/IIbisSessions.ts';
import type { IJournal } from '../abstractions/IJournal.ts';
import type { ILessonRepository } from '../abstractions/ILessonRepository.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IPlanSettings } from '../abstractions/IPlanSettings.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { PracticeDeps } from '../practice/PracticeDeps.ts';
import type { WorksheetDeps } from '../worksheets/WorksheetDeps.ts';
import type { WorkspaceDeps } from '../workspace/WorkspaceDeps.ts';

export type IbisDeps = PracticeDeps & {
  ibis: IIbisSessions;
  afterCommit: IAfterCommit;
  profiles: Pick<IProfileRepository, 'read'>;
  planSettings: IPlanSettings;
  days: IDayTimesRepository;
  journal: IJournal;
  ibisEvents: IIbisEvents;
  sheets: WorksheetDeps;
  logger: ILogger;
  workspace: WorkspaceDeps;
  lessons: Pick<ILessonRepository, 'read'>;
};
