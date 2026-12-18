import { z } from 'zod';

import type { Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, languageTags, SUBJECT_ID_LENGTH, text } from '../../schemas.ts';
import type { SubjectDeps } from '../SubjectDeps.ts';

const schema = z.object({ kidId, subjectId: text(SUBJECT_ID_LENGTH), tags: languageTags });
type Input = z.output<typeof schema>;

export const SetSubjectLanguagesCommand = defineCommand<Subject>()('SetSubjectLanguages', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class SetSubjectLanguagesCommandHandler implements RequestHandler<Input, Subject> {
  private readonly deps: SubjectDeps;

  constructor(deps: SubjectDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, tags }: Input): Promise<Subject> {
    return (await this.deps.subjects.load(kidId)).changeLanguages(subjectId, tags);
  }
}
