import type { IClock } from '../abstractions/IClock.ts';
import type { IContentRepository } from '../abstractions/IContentRepository.ts';
import type { IGlossaryRepository } from '../abstractions/IGlossaryRepository.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { ILearningRecordRepository } from '../abstractions/ILearningRecordRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { IMissionRepository } from '../abstractions/IMissionRepository.ts';
import type { INoteRepository } from '../abstractions/INoteRepository.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { ISourceNotesRepository } from '../abstractions/ISourceNotesRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type WorkspaceDeps = {
  missions: IMissionRepository;
  glossary: IGlossaryRepository;
  sources: ISourceNotesRepository;
  notes: INoteRepository;
  records: ILearningRecordRepository;
  topics: Pick<ITopicRepository, 'read'>;
  subjects: Pick<ISubjectRepository, 'read'>;
  profiles: Pick<IProfileRepository, 'read'>;
  materials: Pick<IMaterialRepository, 'list'>;
  jobs: Pick<IJobRepository, 'readAll'>;
  content: Pick<IContentRepository, 'read'>;
  clock: IClock;
  ids: IIdGenerator;
};
