import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceStart } from '../ibisSchemas.ts';

const schema = z.object({ kidId, start: practiceStart });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the new practice saves itself to tutor/current.json for a crash (ADR 005), and a practice it
// replaces is saved by FinishPractice, its own command with its own unit of work (one here would wait for its locks).
export const StartIbisPracticeCommand = defineCommand<string>()('StartIbisPractice', schema, { unitOfWork: false });

export class StartIbisPracticeCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<string> {
    return (await this.deps.ibis.host(input.kidId)).startPractice(input.start);
  }
}
