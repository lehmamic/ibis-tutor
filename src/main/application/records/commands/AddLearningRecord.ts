import { z } from 'zod';

import {
  formatNumber,
  MAX_RECORD_ITEMS,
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
  kind: strictOneOf(['understood', 'priorKnowledge', 'misconceptionCorrected', 'wobbling']),
  title: text(TITLE_LENGTH),
  text: text(RECORD_TEXT_LENGTH),
  evidence: filledText(300),
  implications: filledText(300),
  itemIds: list(MAX_RECORD_ITEMS, 60),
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

  async handle({ kidId, subjectId, topicIds, itemIds, supersedes, ...record }: Input): Promise<string> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    const topics: string[] = [];
    for (const id of topicIds) topics.push((await knownTopic(this.deps, kidId, subject.id, id))!);
    await this.checkItems(kidId, subject.id, itemIds);
    const log = await this.deps.records.load(kidId);
    const added = log.add(
      { ...record, subject: subject.id, topicIds: topics, itemIds },
      'ibis',
      this.deps.clock.now(),
      supersedes,
    );
    return `Saved as ${formatNumber(added.number)}.`;
  }

  private async checkItems(kidId: string, subjectId: string, itemIds: readonly string[]): Promise<void> {
    if (!itemIds.length) return;
    const { tasks, words } = await this.deps.content.read(kidId);
    const own = new Set([...tasks, ...words].filter((x) => x.subject === subjectId).map((x) => x.id));
    const unknown = itemIds.filter((id) => !own.has(id));
    if (unknown.length)
      throw new Error(
        `Unknown item ids for subject ${subjectId}: ${unknown.slice(0, 5).join(', ')}. Use wordId or taskId from get_topic_state or next_round.`,
      );
  }
}
