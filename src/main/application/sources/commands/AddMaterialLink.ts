import { z } from 'zod';

import { webAddress } from '../../../domain/material/webAddress.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, kidIssue, requiredText } from '../../schemas.ts';
import { queueSourceSearch } from '../queueSourceSearch.ts';
import type { SourceDeps } from '../SourceDeps.ts';

export const NOT_A_PAGE = 'Das ist keine gültige Adresse. Sie muss mit https:// beginnen.';
export const LINK_GAP = 'Die Eltern schlagen diese Seite vor.';

const schema = z.object({
  kidId,
  subjectId: requiredText(20),
  topicId: filledText(60),
  url: z.unknown().transform((raw, ctx) => {
    const url = webAddress(raw);
    if (url) return url;
    kidIssue(ctx, NOT_A_PAGE);
    return z.NEVER;
  }),
});
type Input = z.output<typeof schema>;

export const AddMaterialLinkCommand = defineCommand<true>()('AddMaterialLink', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class AddMaterialLinkCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: SourceDeps;

  constructor(deps: SourceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, topicId, url }: Input): Promise<true> {
    await queueSourceSearch(this.deps, kidId, { subjectId, topicId }, { gap: LINK_GAP, url }, 'inbox');
    return true;
  }
}
