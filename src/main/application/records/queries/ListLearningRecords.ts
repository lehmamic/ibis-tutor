import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, token } from '../../schemas.ts';
import type { WorkspaceDeps } from '../../workspace/WorkspaceDeps.ts';
import { listed, type ListedRecord } from '../listed.ts';

export const listLearningRecordsArgs = { subjectId: filledText(20), all: z.boolean().optional() };

const schema = z.object({ kidId, token, ...listLearningRecordsArgs });
type Input = z.output<typeof schema>;

export const ListLearningRecordsQuery = defineQuery<ListedRecord[]>()('ListLearningRecords', schema);

export class ListLearningRecordsQueryHandler implements RequestHandler<Input, ListedRecord[]> {
  private readonly deps: Pick<WorkspaceDeps, 'records'>;

  constructor(deps: Pick<WorkspaceDeps, 'records'>) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, all }: Input): Promise<ListedRecord[]> {
    const log = await this.deps.records.read(kidId);
    return log.list({ subject: subjectId, activeOnly: !all }).map(listed);
  }
}
