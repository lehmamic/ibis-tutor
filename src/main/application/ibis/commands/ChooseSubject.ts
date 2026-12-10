import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { runningPractice, showPractice } from '../runningPractice.ts';

export const chooseSubjectArgs = { subjectId: z.string() };

const schema = z.object({ kidId, token, args: z.object(chooseSubjectArgs) });
type Input = z.output<typeof schema>;

export const ChooseSubjectCommand = defineCommand<string>()('ChooseSubject', schema);

export class ChooseSubjectCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const running = await runningPractice(this.deps, token, kidId);
    if (!(await this.deps.subjects.read(kidId)).has(args.subjectId))
      throw new Error('Unknown subject. Use an id from get_learner.');
    running.practice.chooseSubject(args.subjectId);
    await showPractice(this.deps, kidId, running);
    return 'Subject set: ' + args.subjectId;
  }
}
