// IMaterialStore.ts – What belongs to material but is no aggregate: the uploaded files (material/), the words and
// tasks made from it (they know it by materialId), and the views of the pages. Changes are written at once, under
// the content lock of the command.
import type { MaterialTree } from '../../../shared/views/material.ts';
import type { MaterialEntry } from '../../domain/material/types.ts';

export type ContentPlace = { subjectId: string; topicId?: string };

export interface IMaterialStore {
  list(kidId: string): Promise<MaterialEntry[]>;
  overview(kidId: string): Promise<MaterialTree>;
  // Writes the files of one upload into material/ (never over another file). remove() takes them away again.
  saveUpload(
    kidId: string,
    files: { name: string; bytes: ArrayBuffer }[],
  ): Promise<{ names: string[]; remove(): Promise<void> }>;
  // The words and tasks of one material go to a subject and topic; tag: the words' first tag.
  moveContent(kidId: string, materialId: string, to: ContentPlace, tag?: string): Promise<void>;
  // The words and tasks of one material leave practising.
  removeContent(kidId: string, materialId: string): Promise<void>;
  // Do words, tasks, practice sessions or a job other than exceptJob still use the subject?
  subjectUsed(kidId: string, subjectId: string, exceptJob: string): Promise<boolean>;
  // The stumbling blocks approved jobs of the subject gave, but exceptJob.
  stumblingBlocksGiven(kidId: string, subjectId: string, exceptJob: string): Promise<Set<string>>;
}
