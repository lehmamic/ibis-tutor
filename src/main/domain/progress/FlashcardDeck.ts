import { Entity } from '../Entity.ts';
import { cardAfter, type Cards } from './flashcards.ts';

export type FlashcardFiles = { cards: Cards };

export class FlashcardDeck extends Entity {
  #cards: Cards;

  private constructor(kidId: string, cards: Cards) {
    super(kidId);
    this.#cards = { ...cards };
  }

  static restore(kidId: string, cards: Cards | null | undefined): FlashcardDeck {
    return new FlashcardDeck(kidId, cards && typeof cards === 'object' ? cards : {});
  }

  get cards(): Cards {
    return { ...this.#cards };
  }

  answer(wordId: string, correct: boolean, today: string): void {
    this.#cards = cardAfter(this.#cards, wordId, correct, today);
  }

  toFiles(): FlashcardFiles {
    return { cards: this.cards };
  }
}
