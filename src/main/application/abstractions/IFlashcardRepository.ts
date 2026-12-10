import type { FlashcardDeck } from '../../domain/progress/FlashcardDeck.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IFlashcardRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<FlashcardDeck>;
  read(kidId: string): Promise<FlashcardDeck>;
}
