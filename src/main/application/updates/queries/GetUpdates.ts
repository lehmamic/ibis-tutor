// GetUpdates.ts – Whether an update is there and how updates work. Everyone sees it; null while the data folder is missing.
import { z } from 'zod';

import type { UpdateView } from '../../../../shared/views/settings.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetUpdatesQuery = defineQuery<UpdateView | null>()('GetUpdates', schema, { folder: 'none' });

export class GetUpdatesQueryHandler implements RequestHandler<Input, UpdateView | null> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<UpdateView | null> {
    return Promise.resolve(this.deps.updates.current()?.view() ?? null);
  }
}
