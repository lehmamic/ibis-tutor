import type { IFlashcardRepository } from '../../application/abstractions/IFlashcardRepository.ts';
import { FlashcardDeck, type FlashcardFiles } from '../../domain/progress/FlashcardDeck.ts';
import type { Cards } from '../../domain/progress/flashcards.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

export class JsonFlashcardRepository
  extends AggregateSessions<FlashcardFiles, FlashcardDeck>
  implements IFlashcardRepository
{
  protected readonly fileNames: readonly 'cards'[] = ['cards'];

  protected async readFiles(kidId: string): Promise<FlashcardFiles> {
    return { cards: await readKidFile(kidId, 'flashcards.json', {}) };
  }

  protected writeFile(kidId: string, _name: 'cards', content: Cards): Promise<void> {
    return writeKidFile(kidId, 'flashcards.json', content);
  }

  protected restore(kidId: string, files: FlashcardFiles): FlashcardDeck {
    return FlashcardDeck.restore(kidId, files.cards);
  }
}
