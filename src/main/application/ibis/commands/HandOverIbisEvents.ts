import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId, events: z.array(z.object({ at: z.string(), text: z.string() })) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: the events are Ibis' inbox, not the kid's data; they have their own lock (eventFile.ts).
export const HandOverIbisEventsCommand = defineCommand<void>()('HandOverIbisEvents', schema, { unitOfWork: false });

export class HandOverIbisEventsCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: Pick<IbisDeps, 'ibisEvents'>;

  constructor(deps: Pick<IbisDeps, 'ibisEvents'>) {
    this.deps = deps;
  }

  handle({ kidId, events }: Input): Promise<void> {
    return this.deps.ibisEvents.drop(kidId, events);
  }
}
