// IsParentsOpen.ts – Is the parents' area open (the password lately, or the adults mode)?
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const IsParentsOpenQuery = defineQuery<boolean>()('IsParentsOpen', schema, { folder: 'none' });

export class IsParentsOpenQueryHandler implements RequestHandler<Input, boolean> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<boolean> {
    return Promise.resolve(this.deps.lock.isOpen());
  }
}
