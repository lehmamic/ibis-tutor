import { z } from 'zod';

import type { Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, SUBJECT_ID_LENGTH, text } from '../../schemas.ts';
import type { SubjectDeps } from '../SubjectDeps.ts';

const schema = z.object({ kidId, subjectId: text(SUBJECT_ID_LENGTH), on: z.boolean() });
type Input = z.output<typeof schema>;

export const SetListeningCommand = defineCommand<Subject>()('SetListening', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class SetListeningCommandHandler implements RequestHandler<Input, Subject> {
  private readonly deps: SubjectDeps;

  constructor(deps: SubjectDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, on }: Input): Promise<Subject> {
    return (await this.deps.subjects.load(kidId)).setListening(subjectId, on);
  }
}
