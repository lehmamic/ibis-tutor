import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import { type Composed, composedSheetArgs, composeWorksheet } from '../composeWorksheet.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, sheet: z.object(composedSheetArgs) });
type Input = z.output<typeof schema>;

export const ComposeWorksheetCommand = defineCommand<Composed>()('ComposeWorksheet', schema);

export class ComposeWorksheetCommandHandler implements RequestHandler<Input, Composed> {
  private readonly deps: WorksheetDeps;

  constructor(deps: WorksheetDeps) {
    this.deps = deps;
  }

  handle({ kidId, sheet }: Input): Promise<Composed> {
    return composeWorksheet(this.deps, kidId, sheet);
  }
}
