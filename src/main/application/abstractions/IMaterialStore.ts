import type { MaterialTree } from '../../../shared/views/material.ts';
import type { MaterialEntry } from '../../domain/material/types.ts';

export interface IMaterialStore {
  list(kidId: string): Promise<MaterialEntry[]>;
  overview(kidId: string): Promise<MaterialTree>;
  saveUpload(
    kidId: string,
    files: { name: string; bytes: ArrayBuffer }[],
  ): Promise<{ names: string[]; remove(): Promise<void> }>;
  // Why without words and tasks: they are read from the content aggregate, which holds this command's changes.
  subjectUsed(kidId: string, subjectId: string, exceptJob: string): Promise<boolean>;
  stumblingBlocksGiven(kidId: string, subjectId: string, exceptJob: string): Promise<Set<string>>;
}
