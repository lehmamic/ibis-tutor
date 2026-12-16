import type { IReferenceRepository } from '../../application/abstractions/IReferenceRepository.ts';
import { ReferenceBook } from '../../domain/lessons/ReferenceBook.ts';
import type { ReferencesFile } from '../../domain/lessons/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonReferenceRepository
  extends OneFileSessions<'references', ReferencesFile, ReferenceBook>
  implements IReferenceRepository
{
  constructor() {
    super('references', ReferenceBook.restore);
  }

  protected readValue(kidId: string): Promise<ReferencesFile> {
    return readKidFile(kidId, 'references.json', []);
  }

  protected writeValue(kidId: string, value: ReferencesFile): Promise<void> {
    return writeKidFile(kidId, 'references.json', value);
  }
}
