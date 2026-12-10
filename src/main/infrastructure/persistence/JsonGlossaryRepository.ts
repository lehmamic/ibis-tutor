import type { IGlossaryRepository } from '../../application/abstractions/IGlossaryRepository.ts';
import { Glossary } from '../../domain/workspace/Glossary.ts';
import type { GlossaryTerm } from '../../domain/workspace/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonGlossaryRepository
  extends OneFileSessions<'glossary', GlossaryTerm[], Glossary>
  implements IGlossaryRepository
{
  constructor() {
    super('glossary', Glossary.restore);
  }

  protected readValue(kidId: string): Promise<GlossaryTerm[]> {
    return readKidFile(kidId, 'glossary.json', []);
  }

  protected writeValue(kidId: string, value: GlossaryTerm[]): Promise<void> {
    return writeKidFile(kidId, 'glossary.json', value);
  }
}
