import type { MaterialTree } from '../../../shared/views/material.ts';
import type { MaterialEntry } from '../../domain/material/types.ts';

export type ContentPlace = { subjectId: string; topicId?: string };

export interface IMaterialStore {
  list(kidId: string): Promise<MaterialEntry[]>;
  overview(kidId: string): Promise<MaterialTree>;
  saveUpload(
    kidId: string,
    files: { name: string; bytes: ArrayBuffer }[],
  ): Promise<{ names: string[]; remove(): Promise<void> }>;
  moveContent(kidId: string, materialId: string, to: ContentPlace, tag?: string): Promise<void>;
  removeContent(kidId: string, materialId: string): Promise<void>;
  subjectUsed(kidId: string, subjectId: string, exceptJob: string): Promise<boolean>;
  stumblingBlocksGiven(kidId: string, subjectId: string, exceptJob: string): Promise<Set<string>>;
}
