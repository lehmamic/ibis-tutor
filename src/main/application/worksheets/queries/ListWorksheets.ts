import { z } from 'zod';

import type { WorksheetListItem } from '../../../../shared/views/worksheets.ts';
import { sheetContent, sheetTopic } from '../../../domain/worksheets/sheetTopic.ts';
import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { checkCount, isOpenSheet, isReadingSheet, missingTasksOf } from '../../../domain/worksheets/Worksheet.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListWorksheetsQuery = defineQuery<WorksheetListItem[]>()('ListWorksheets', schema);

export class ListWorksheetsQueryHandler implements RequestHandler<Input, WorksheetListItem[]> {
  private readonly deps: Pick<WorksheetDeps, 'worksheets' | 'topics' | 'content'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets' | 'topics' | 'content'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<WorksheetListItem[]> {
    const [sheets, book, tasks] = await Promise.all([
      this.deps.worksheets.list(kidId),
      this.deps.topics.read(kidId),
      this.deps.content.read(kidId).then(sheetContent),
    ]);
    const topics = book.list();
    return sheets.map((sheet) => {
      const current = sheetTopic(topics, sheet, tasks);
      return {
        ...sheet,
        ...(current ? { currentTopicId: current.id } : {}),
        free: !sheet.goalId && !current,
        open: isOpenSheet(sheet),
        reading: isReadingSheet(sheet),
        missing: missingTasksOf(sheet),
        ...(sheet.status === 'checked' && sheet.check ? { score: scoreOf(sheet.check) } : {}),
      };
    });
  }
}

const scoreOf = (check: NonNullable<WorksheetRecord['check']>) => {
  const { right, total, unsure } = checkCount(check);
  return { right, total, unsure: unsure.length };
};
