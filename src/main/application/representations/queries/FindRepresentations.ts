import { z } from 'zod';

import { type Found, LIBRARY_LIMITS } from '../../../domain/representations/RepresentationLibrary.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { boundedList, kidId, token } from '../../schemas.ts';
import type { RepresentationDeps } from '../RepresentationDeps.ts';

export const findRepresentationsArgs = {
  words: boundedList(LIBRARY_LIMITS.words, LIBRARY_LIMITS.keyword).describe(
    'Words that name the figure: its kind, what it shows and the terms of the textbook.',
  ),
};

const schema = z.object({ kidId, token, ...findRepresentationsArgs });
type Input = z.output<typeof schema>;

export type FoundRepresentations = { templates: Found[] };

export const FindRepresentationsQuery = defineQuery<FoundRepresentations>()('FindRepresentations', schema);

type Deps = Pick<RepresentationDeps, 'library' | 'sessions'>;

export class FindRepresentationsQueryHandler implements RequestHandler<Input, FoundRepresentations> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, token, words }: Input): Promise<FoundRepresentations> {
    this.deps.sessions.job(token, kidId);
    return { templates: (await this.deps.library.read()).search(words) };
  }
}
