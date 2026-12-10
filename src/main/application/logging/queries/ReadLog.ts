import { z } from 'zod';

import type { LogPage } from '../../../../shared/views/log.ts';
import { LOG_LEVELS } from '../../abstractions/ILogger.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { LoggingDeps } from '../LoggingDeps.ts';
import { DEFAULT_PAGE_SIZE, readPage } from '../logQuery.ts';
import { logKey } from '../logSchemas.ts';

export const MAX_LOG_PAGE = 500;
export const MAX_LOG_SEARCH = 200;
export const MAX_LOG_AREA = 60;

const area = z.string().trim().min(1).max(MAX_LOG_AREA);

const schema = z.object({
  levels: z.array(z.enum(LOG_LEVELS)).max(LOG_LEVELS.length).optional(),
  areas: z.array(area).max(50).optional(),
  since: z.iso.datetime().optional(),
  until: z.iso.datetime().optional(),
  text: z.string().max(MAX_LOG_SEARCH).optional(),
  group: z.string().min(1).max(100).optional(),
  before: logKey.optional(),
  after: logKey.optional(),
  limit: z.number().int().min(1).max(MAX_LOG_PAGE).default(DEFAULT_PAGE_SIZE),
  live: z.boolean().optional(),
});
type Input = z.output<typeof schema>;

export const ReadLogQuery = defineQuery<LogPage>()('ReadLog', schema, {
  access: (input) => (input.live ? 'parentsQuiet' : 'parents'),
  folder: 'none',
});

export class ReadLogQueryHandler implements RequestHandler<Input, LogPage> {
  private readonly deps: LoggingDeps;

  constructor(deps: LoggingDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<LogPage> {
    return readPage(await this.deps.logs.records(), input);
  }
}
