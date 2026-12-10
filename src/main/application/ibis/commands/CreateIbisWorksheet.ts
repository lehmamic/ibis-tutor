import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import { type Composed, composedSheetArgs, composeWorksheet } from '../../worksheets/composeWorksheet.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const createWorksheetArgs = composedSheetArgs;

const schema = z.object({ kidId, token, args: z.object(createWorksheetArgs) });
type Input = z.output<typeof schema>;

export const CreateIbisWorksheetCommand = defineCommand<Composed>()('CreateIbisWorksheet', schema);

export class CreateIbisWorksheetCommandHandler implements RequestHandler<Input, Composed> {
  private readonly deps: Pick<IbisDeps, 'ibis' | 'sheets'>;

  constructor(deps: Pick<IbisDeps, 'ibis' | 'sheets'>) {
    this.deps = deps;
  }

  handle({ kidId, token, args }: Input): Promise<Composed> {
    this.deps.ibis.talk(token, kidId);
    return composeWorksheet(this.deps.sheets, kidId, args);
  }
}
