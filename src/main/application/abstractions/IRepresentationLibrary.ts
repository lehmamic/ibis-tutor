import type { RepresentationLibrary } from '../../domain/representations/RepresentationLibrary.ts';
import type { RepresentationSource } from '../../domain/representations/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

// Why a participant: the library is shared by every kid; a command's changes are written with its other files.
export interface IRepresentationLibrary extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<RepresentationLibrary>;
  read(): Promise<RepresentationLibrary>;
  original(source: RepresentationSource): Promise<string | null>;
}
