import { z } from 'zod';

import { RECORD_TEXT_LENGTH, TITLE_LENGTH } from '../../../domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../../domain/records/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, optionalText } from '../../schemas.ts';
import type { WorkspaceDeps } from '../../workspace/WorkspaceDeps.ts';

const schema = z.object({
  kidId,
  number: z.number().int().positive(),
  title: optionalText(TITLE_LENGTH),
  text: optionalText(RECORD_TEXT_LENGTH),
  evidence: optionalText(300),
  implications: optionalText(300),
});
type Input = z.output<typeof schema>;

export const CorrectLearningRecordCommand = defineCommand<LearningRecord>()('CorrectLearningRecord', schema, {
  access: 'parents',
});

export class CorrectLearningRecordCommandHandler implements RequestHandler<Input, LearningRecord> {
  private readonly deps: Pick<WorkspaceDeps, 'records'>;

  constructor(deps: Pick<WorkspaceDeps, 'records'>) {
    this.deps = deps;
  }

  async handle({ kidId, number, ...change }: Input): Promise<LearningRecord> {
    return (await this.deps.records.load(kidId)).correct(number, change);
  }
}
