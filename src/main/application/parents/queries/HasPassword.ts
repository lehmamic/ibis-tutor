// HasPassword.ts – Is there a parents' password yet? Answers while the data folder is missing.
import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const HasPasswordQuery = defineQuery<boolean>()('HasPassword', schema, { folder: 'none' });

export class HasPasswordQueryHandler implements RequestHandler<Input, boolean> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<boolean> {
    return this.deps.password.hasPassword();
  }
}
