import type { IContentRepository } from '../../application/abstractions/IContentRepository.ts';
import type { ILearningStateRepository } from '../../application/abstractions/ILearningStateRepository.ts';
import type { IPracticeRecord, PracticeContent } from '../../application/abstractions/IPracticeRecord.ts';
import type { ISessionRepository } from '../../application/abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../../application/abstractions/ISubjectRepository.ts';
import type { Session } from '../../domain/kids/types.ts';

type Repositories = {
  subjects: Pick<ISubjectRepository, 'read'>;
  content: Pick<IContentRepository, 'read'>;
  learning: Pick<ILearningStateRepository, 'read'>;
  sessions: Pick<ISessionRepository, 'recent'>;
};

export class PracticeRecord implements IPracticeRecord {
  readonly #repositories: Repositories;

  constructor(repositories: Repositories) {
    this.#repositories = repositories;
  }

  async read(kidId: string): Promise<PracticeContent> {
    const { subjects, content, learning } = this.#repositories;
    const [list, book, states] = await Promise.all([subjects.read(kidId), content.read(kidId), learning.read(kidId)]);
    return {
      subjects: list.list(),
      tasks: book.tasks.map((t) => ({ ...t })),
      words: book.words.map((w) => ({ ...w })),
      states: states.states,
    };
  }

  recentSessions(kidId: string, count: number): Promise<Session[]> {
    return this.#repositories.sessions.recent(kidId, count);
  }
}
