// ListWorksheets.ts – The kid's worksheets, newest first.
import { z } from 'zod';

import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListWorksheetsQuery = defineQuery<WorksheetRecord[]>()('ListWorksheets', schema);

export class ListWorksheetsQueryHandler implements RequestHandler<Input, WorksheetRecord[]> {
  private readonly deps: Pick<WorksheetDeps, 'worksheets'>;

  constructor(deps: Pick<WorksheetDeps, 'worksheets'>) {
    this.deps = deps;
  }

  handle(input: Input): Promise<WorksheetRecord[]> {
    return this.deps.worksheets.list(input.kidId);
  }
}
