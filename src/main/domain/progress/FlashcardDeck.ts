import { Entity } from '../Entity.ts';
import { cardAfter, type Cards } from './flashcards.ts';

export type FlashcardFiles = { cards: Cards };
export type WordAnswer = { wordId: string; correct: boolean };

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

  answerSession(sessionId: string, answers: readonly WordAnswer[], today: string): void {
    const movedBefore = new Set(answers.map((a) => a.wordId).filter((w) => this.#cards[w]?.session === sessionId));
    for (const { wordId, correct } of answers)
      if (!movedBefore.has(wordId)) this.#cards = cardAfter(this.#cards, wordId, correct, today, sessionId);
  }

  toFiles(): FlashcardFiles {
    return { cards: this.cards };
  }
}
