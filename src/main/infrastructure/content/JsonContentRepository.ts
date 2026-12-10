import type { IContentRepository } from '../../application/abstractions/IContentRepository.ts';
import { ContentBook } from '../../domain/content/ContentBook.ts';
import type { ContentFiles } from '../../domain/content/types.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

const FILE_NAMES = { words: 'words.json', tasks: 'tasks.json' } as const;

export class JsonContentRepository extends AggregateSessions<ContentFiles, ContentBook> implements IContentRepository {
  protected readonly fileNames: readonly (keyof ContentFiles)[] = ['words', 'tasks'];

  protected async readFiles(kidId: string): Promise<ContentFiles> {
    const [words, tasks] = await Promise.all([
      readKidFile(kidId, 'words.json', []),
      readKidFile(kidId, 'tasks.json', []),
    ]);
    return { words, tasks };
  }

  protected writeFile<N extends keyof ContentFiles>(kidId: string, name: N, content: ContentFiles[N]): Promise<void> {
    return writeKidFile(kidId, FILE_NAMES[name], content as never);
  }

  protected restore(kidId: string, files: ContentFiles): ContentBook {
    return ContentBook.restore(kidId, files);
  }
}
