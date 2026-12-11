import { z } from 'zod';

import {
  formatNumber,
  parseNumber,
  RECORD_TEXT_LENGTH,
  TITLE_LENGTH,
} from '../../../domain/records/LearningRecordLog.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, list, requiredText, strictOneOf, text, token } from '../../schemas.ts';
import { knownSubject, knownTopic } from '../../workspace/workspace.ts';
import type { WorkspaceDeps } from '../../workspace/WorkspaceDeps.ts';

export const addLearningRecordArgs = {
  subjectId: requiredText(20),
  topicIds: list(5, 60),
  kind: strictOneOf(['understood', 'priorKnowledge', 'misconceptionCorrected']),
  title: text(TITLE_LENGTH),
  text: text(RECORD_TEXT_LENGTH),
  evidence: filledText(300),
  implications: filledText(300),
  supersedes: filledText(10).transform((value, ctx) => {
    if (value === undefined) return undefined;
    const number = parseNumber(value);
    if (number === undefined) ctx.addIssue({ code: 'custom', message: 'a record number like LR-0003' });
    return number;
  }),
};

const schema = z.object({ kidId, token, ...addLearningRecordArgs });
type Input = z.output<typeof schema>;

export const AddLearningRecordCommand = defineCommand<string>()('AddLearningRecord', schema);

export class AddLearningRecordCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, topicIds, supersedes, ...record }: Input): Promise<string> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    const topics: string[] = [];
    for (const id of topicIds) topics.push((await knownTopic(this.deps, kidId, subject.id, id))!);
    const log = await this.deps.records.load(kidId);
    const added = log.add(
      { ...record, subject: subject.id, topicIds: topics },
      'ibis',
      this.deps.clock.now(),
      supersedes,
    );
    return `Saved as ${formatNumber(added.number)}.`;
  }
}
