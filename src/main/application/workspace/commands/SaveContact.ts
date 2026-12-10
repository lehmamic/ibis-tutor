import { z } from 'zod';

import { type Contact, CONTACT_ROLES } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, oneOf, text } from '../../schemas.ts';
import { knownSubject } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({
  kidId,
  contactId: filledText(60),
  subjectId: filledText(20),
  role: oneOf(CONTACT_ROLES),
  name: text(60),
  reach: text(120),
});
type Input = z.output<typeof schema>;

export const SaveContactCommand = defineCommand<Contact>()('SaveContact', schema, { access: 'parents' });

export class SaveContactCommandHandler implements RequestHandler<Input, Contact> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, contactId, subjectId, role, name, reach }: Input): Promise<Contact> {
    const subject = subjectId ? (await knownSubject(this.deps, kidId, subjectId)).id : undefined;
    const id = contactId ?? this.deps.ids.newId('ct');
    return (await this.deps.sources.load(kidId)).saveContact(id, { subject, role, name, reach });
  }
}
