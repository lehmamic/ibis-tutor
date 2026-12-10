import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, contactId: requiredText(60) });
type Input = z.output<typeof schema>;

export const RemoveContactCommand = defineCommand()('RemoveContact', schema, { access: 'parents' });

export class RemoveContactCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: Pick<WorkspaceDeps, 'sources'>;

  constructor(deps: Pick<WorkspaceDeps, 'sources'>) {
    this.deps = deps;
  }

  async handle({ kidId, contactId }: Input): Promise<void> {
    (await this.deps.sources.load(kidId)).removeContact(contactId);
  }
}
