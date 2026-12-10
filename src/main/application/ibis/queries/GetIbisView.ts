// GetIbisView.ts – What the Ibis panel shows now.
import { z } from 'zod';

import type { IbisView } from '../../../../shared/views/ibis.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetIbisViewQuery = defineQuery<IbisView>()('GetIbisView', schema);

export class GetIbisViewQueryHandler implements RequestHandler<Input, IbisView> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<IbisView> {
    return (await this.deps.ibis.host(input.kidId)).view();
  }
}
