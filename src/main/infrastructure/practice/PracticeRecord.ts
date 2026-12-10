import type { IContentRepository } from '../../application/abstractions/IContentRepository.ts';
import type { IFlashcardRepository } from '../../application/abstractions/IFlashcardRepository.ts';
import type { IPracticeRecord, PracticeContent } from '../../application/abstractions/IPracticeRecord.ts';
import type { ISessionRepository } from '../../application/abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../../application/abstractions/ISubjectRepository.ts';
import type { Session } from '../../domain/kids/types.ts';

type Repositories = {
  subjects: Pick<ISubjectRepository, 'read'>;
  content: Pick<IContentRepository, 'read'>;
  flashcards: Pick<IFlashcardRepository, 'read'>;
  sessions: Pick<ISessionRepository, 'recent'>;
};

export class PracticeRecord implements IPracticeRecord {
  readonly #repositories: Repositories;

  constructor(repositories: Repositories) {
    this.#repositories = repositories;
  }

  async read(kidId: string): Promise<PracticeContent> {
    const { subjects, content, flashcards } = this.#repositories;
    const [list, book, deck] = await Promise.all([subjects.read(kidId), content.read(kidId), flashcards.read(kidId)]);
    return {
      subjects: list.list(),
      tasks: book.tasks.map((t) => ({ ...t })),
      words: book.words.map((w) => ({ ...w })),
      cards: deck.cards,
    };
  }

  recentSessions(kidId: string, count: number): Promise<Session[]> {
    return this.#repositories.sessions.recent(kidId, count);
  }
}
