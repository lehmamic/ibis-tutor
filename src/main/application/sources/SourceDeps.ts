import type { IAppMode } from '../abstractions/IAppMode.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { ISettings } from '../abstractions/ISettings.ts';
import type { ISourceNotesRepository } from '../abstractions/ISourceNotesRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import type { IWebPageOpener } from '../abstractions/IWebPageOpener.ts';

export type SourceDeps = {
  jobs: IJobRepository;
  materials: Pick<IMaterialRepository, 'add'>;
  subjects: Pick<ISubjectRepository, 'read'>;
  topics: Pick<ITopicRepository, 'read'>;
  sources: ISourceNotesRepository;
  profiles: Pick<IProfileRepository, 'read'>;
  settings: Pick<ISettings, 'sourceSearch'>;
  mode: IAppMode;
  actor: ICurrentActor;
  pages: IWebPageOpener;
  clock: IClock;
  ids: IIdGenerator;
};
