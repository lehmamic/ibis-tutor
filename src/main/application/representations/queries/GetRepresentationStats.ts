import { z } from 'zod';

import type { RepresentationStats } from '../../../../shared/views/representations.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { RepresentationDeps } from '../RepresentationDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const GetRepresentationStatsQuery = defineQuery<RepresentationStats>()('GetRepresentationStats', schema, {
  access: 'parents',
});

type Deps = Pick<RepresentationDeps, 'kids' | 'content' | 'jobs' | 'library'>;

const bump = (counts: Map<string, number>, id: string | undefined) => {
  if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
};

export class GetRepresentationStatsQueryHandler implements RequestHandler<Input, RepresentationStats> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<RepresentationStats> {
    const tasks = new Map<string, number>();
    const reports = new Map<string, number>();
    const totals = { fallbacks: 0, traced: 0, unlinked: 0 };
    for (const kid of await this.deps.kids.list()) {
      for (const task of (await this.deps.content.read(kid.id)).tasks) {
        bump(tasks, task.representation?.source?.id);
        if (task.representation && !task.representation.source) totals.unlinked++;
        if (task.graphic) totals.traced++;
        else if (task.original && !task.representation) totals.fallbacks++;
      }
      for (const job of await this.deps.jobs.readAll(kid.id))
        if (job.kind === 'representation') bump(reports, job.revision?.templateId);
    }
    const templates = (await this.deps.library.read()).stats().map((t) => ({
      id: t.id,
      name: t.name,
      versions: t.versions,
      pending: t.pending,
      tasks: tasks.get(t.id) ?? 0,
      reports: reports.get(t.id) ?? 0,
    }));
    return { templates: templates.sort((a, b) => b.tasks - a.tasks || b.reports - a.reports), ...totals };
  }
}
