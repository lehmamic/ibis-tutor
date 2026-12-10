// KidSays.ts – The kid writes to Ibis in the panel (or clicks one of Ibis' answers).
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { page } from '../ibisSchemas.ts';

const schema = z.object({ kidId, text: text(500), page });
type Input = z.output<typeof schema>;

// No UnitOfWork: the message goes into the panel and the transcript (Ibis' own notes, not the kid's data).
export const KidSaysCommand = defineCommand<true>()('KidSays', schema, { unitOfWork: false });

export class KidSaysCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    (await this.deps.ibis.host(input.kidId)).kidSays(input.text, input.page);
    return true;
  }
}
