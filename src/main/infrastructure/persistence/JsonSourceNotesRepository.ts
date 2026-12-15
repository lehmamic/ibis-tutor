import type { ISourceNotesRepository } from '../../application/abstractions/ISourceNotesRepository.ts';
import { SourceNotes } from '../../domain/workspace/SourceNotes.ts';
import type { SourceNotesFile } from '../../domain/workspace/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonSourceNotesRepository
  extends OneFileSessions<'sources', SourceNotesFile, SourceNotes>
  implements ISourceNotesRepository
{
  constructor() {
    super('sources', SourceNotes.restore);
  }

  protected readValue(kidId: string): Promise<SourceNotesFile> {
    return readKidFile(kidId, 'sources.json', { purposes: {}, gaps: [], contacts: [], rejected: [] });
  }

  protected writeValue(kidId: string, value: SourceNotesFile): Promise<void> {
    return writeKidFile(kidId, 'sources.json', value);
  }
}
