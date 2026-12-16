import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { glossaryPage } from '../glossaryPage.ts';
import type { LessonDeps } from '../LessonDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const PrintGlossaryCommand = defineCommand<true>()('PrintGlossary', schema);

export class PrintGlossaryCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<true> {
    const page = await glossaryPage(this.deps, kidId, subjectId);
    const pdf = await this.deps.printer.printGlossary(kidId, page);
    await this.deps.afterCommit.run(kidId, () => this.deps.opener.open(pdf));
    return true;
  }
}
