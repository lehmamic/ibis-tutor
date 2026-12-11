import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { DEFAULT_WORDS, type DueWord, listDueWords, MAX_WORDS } from '../library.ts';
import { practiceSubject, runningPractice } from '../runningPractice.ts';

export const listPracticeWordsArgs = { limit: z.number().int().min(1).max(MAX_WORDS).default(DEFAULT_WORDS) };

const schema = z.object({ kidId, token, args: z.object(listPracticeWordsArgs) });
type Input = z.output<typeof schema>;

export const ListPracticeWordsQuery = defineQuery<DueWord[]>()('ListPracticeWords', schema);

export class ListPracticeWordsQueryHandler implements RequestHandler<Input, DueWord[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<DueWord[]> {
    const { practice } = await runningPractice(this.deps, token, kidId);
    const subject = await practiceSubject(this.deps, kidId, practice);
    const [content, book] = await Promise.all([this.deps.record.read(kidId), this.deps.topics.read(kidId)]);
    const today = this.deps.clock.today();
    const due = listDueWords(content, book.list(), subject.id, today, args.limit, practice.scope);
    // Why in a query: see ListPracticeTasks.
    practice.markListed(due.map((w) => w.id));
    return due;
  }
}
