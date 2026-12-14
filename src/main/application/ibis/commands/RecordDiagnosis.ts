import { z } from 'zod';

import { needsCheck } from '../../../domain/content/mathContent.ts';
import { LABEL_IDS } from '../../../domain/practice/mathLabels.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText, strictOneOf, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceSubject, runningPractice } from '../runningPractice.ts';

const TEXT_LENGTH = 200;

export const ONLY_MATHS = 'A diagnosis is only for maths tasks.';

export const recordDiagnosisArgs = {
  shownId: filledText(20),
  label: strictOneOf(LABEL_IDS),
  step: requiredText(TEXT_LENGTH),
  correction: filledText(TEXT_LENGTH),
};

const schema = z.object({ kidId, token, args: z.object(recordDiagnosisArgs) });
type Input = z.output<typeof schema>;

export const RecordDiagnosisCommand = defineCommand<string>()('RecordDiagnosis', schema);

export class RecordDiagnosisCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const { practice } = await runningPractice(this.deps, token, kidId);
    const subject = await practiceSubject(this.deps, kidId, practice);
    const { shownId, label, step, correction } = args;
    const run = practice.wrongRun(shownId);
    if (!needsCheck(subject, run.task.kind)) throw new Error(ONLY_MATHS);
    practice.diagnose({ label, step, ...(correction ? { correction } : {}) }, run.shownId);
    return 'Saved. The kid does not see it.';
  }
}
