import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceStart } from '../ibisSchemas.ts';
import { startIbisPractice } from '../startPractice.ts';

const schema = z.object({ kidId, start: practiceStart });
type Input = z.output<typeof schema>;

export const StartIbisPracticeCommand = defineCommand<string>()('StartIbisPractice', schema, {
  contentLock: () => true,
  profileLock: true,
  ibisNews: true,
});

export class StartIbisPracticeCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, start }: Input): Promise<string> {
    return startIbisPractice(this.deps, kidId, await this.deps.ibis.host(kidId), start);
  }
}
