import { z } from 'zod';

import type { ReportedGap } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, gapId: requiredText(60) });
type Input = z.output<typeof schema>;

export const CloseGapCommand = defineCommand<ReportedGap>()('CloseGap', schema, { access: 'parents' });

export class CloseGapCommandHandler implements RequestHandler<Input, ReportedGap> {
  private readonly deps: Pick<WorkspaceDeps, 'sources' | 'clock'>;

  constructor(deps: Pick<WorkspaceDeps, 'sources' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId, gapId }: Input): Promise<ReportedGap> {
    return (await this.deps.sources.load(kidId)).closeGap(gapId, this.deps.clock.today());
  }
}
