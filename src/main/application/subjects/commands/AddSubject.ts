// AddSubject.ts – The kid adds a subject on the Fächer page (a name that is there already is an error the kid sees).
// Ibis hears about the new subject (SubjectAdded).
import { z } from 'zod';

import type { Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, text } from '../../schemas.ts';
import { SUBJECT_PALETTE } from '../palette.ts';
import type { SubjectDeps } from '../SubjectDeps.ts';

const schema = z.object({ kidId, name: text(30), book: text(60), color: text(7) });
type Input = z.output<typeof schema>;

export const AddSubjectCommand = defineCommand<Subject>()('AddSubject', schema, { contentLock: () => true });

export class AddSubjectCommandHandler implements RequestHandler<Input, Subject> {
  private readonly deps: SubjectDeps;

  constructor(deps: SubjectDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Subject> {
    const list = await this.deps.subjects.load(input.kidId);
    return list.add({ name: input.name, book: input.book, color: input.color }, SUBJECT_PALETTE);
  }
}
