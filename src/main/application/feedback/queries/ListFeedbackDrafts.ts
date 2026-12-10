import { z } from 'zod';

import type { FeedbackKind } from '../../../domain/feedback/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { FeedbackDeps } from '../FeedbackDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export type FeedbackDraftItem = { id: string; kind: FeedbackKind; title: string; createdAt: string };

export const ListFeedbackDraftsQuery = defineQuery<FeedbackDraftItem[]>()('ListFeedbackDrafts', schema, {
  access: 'parents',
  folder: 'none',
});

export class ListFeedbackDraftsQueryHandler implements RequestHandler<Input, FeedbackDraftItem[]> {
  private readonly deps: FeedbackDeps;

  constructor(deps: FeedbackDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<FeedbackDraftItem[]> {
    const all = await this.deps.store.list();
    return all
      .filter((r) => r.status === 'draft')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ id: r.id, kind: r.text.kind, title: r.text.title, createdAt: r.createdAt }));
  }
}
