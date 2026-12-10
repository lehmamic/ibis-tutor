// ChooseSubject.ts – Ibis' tool choose_subject: the subject of a practice started without one.
import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token, toolArgs } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, token, args: toolArgs<{ subjectId: string }>() });
type Input = z.output<typeof schema>;

// No UnitOfWork: it changes only the running practice, which saves itself to tutor/current.json for a crash
// (ADR 005); nothing else of the kid's data is written.
export const ChooseSubjectCommand = defineCommand<string>()('ChooseSubject', schema, { unitOfWork: false });

export class ChooseSubjectCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<string> {
    return Promise.resolve(this.deps.ibis.practice(input.token, input.kidId).chooseSubject(input.args.subjectId));
  }
}
