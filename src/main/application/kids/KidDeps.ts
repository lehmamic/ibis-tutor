import type { IAppMode } from '../abstractions/IAppMode.ts';
import type { IAvatarRepository } from '../abstractions/IAvatarRepository.ts';
import type { IClaudeWork } from '../abstractions/IClaudeWork.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IDataFolderLocation } from '../abstractions/IDataFolderLocation.ts';
import type { IIbisSessions } from '../abstractions/IIbisSessions.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { IKidStore } from '../abstractions/IKidStore.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { IRepresentationLibrary } from '../abstractions/IRepresentationLibrary.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';

export type KidDeps = {
  kids: IKidStore;
  profiles: IProfileRepository;
  avatars: IAvatarRepository;
  library: Pick<IRepresentationLibrary, 'load'>;
  sessions: Pick<ISessionRepository, 'recent'>;
  subjects: ISubjectRepository;
  mode: IAppMode;
  ibis: IIbisSessions;
  claude: Pick<IClaudeWork, 'drawAvatar' | 'cancelAvatar'>;
  location: IDataFolderLocation;
  clock: IClock;
  ids: IIdGenerator;
};
