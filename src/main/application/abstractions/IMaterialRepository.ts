import type { MaterialEntry } from '../../domain/material/MaterialEntry.ts';
import type { MaterialFile } from '../../domain/material/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IMaterialRepository extends IUnitOfWorkParticipant {
  load(kidId: string, materialId: string): Promise<MaterialEntry | null>;
  add(entry: MaterialEntry): void;
  list(kidId: string): Promise<MaterialFile[]>;
}
