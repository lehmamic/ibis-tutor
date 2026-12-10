import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, text } from '../../schemas.ts';
import { finishPractice, type PracticeResult } from '../finishPractice.ts';
import type { PracticeDeps } from '../PracticeDeps.ts';
import { practiceKind } from './SubmitAnswer.ts';

const schema = z.object({
  kidId,
  kind: practiceKind,
  summary: text(600),
  level: z.number().int().min(1).max(5).optional(),
  recovered: z.boolean().optional().default(false),
  startedAt: filledText(40),
});
type Input = z.output<typeof schema>;

export const FinishPracticeCommand = defineCommand<PracticeResult | null>()('FinishPractice', schema, {
  contentLock: () => true,
  profileLock: true,
});

export class FinishPracticeCommandHandler implements RequestHandler<Input, PracticeResult | null> {
  private readonly deps: PracticeDeps;

  constructor(deps: PracticeDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<PracticeResult | null> {
    const practice = await this.deps.practices.load(input.kidId, input.kind);
    if (!practice || practice.isDone || (input.startedAt && practice.info.startedAt !== input.startedAt)) return null;
    return finishPractice(this.deps, practice, {
      summary: input.summary || undefined,
      level: input.kind === 'ibis' ? input.level : undefined,
      recovered: input.recovered,
    });
  }
}
