import { z } from 'zod';

import { uploadedName } from '../../../../shared/contracts/material.ts';
import { materialOverview } from '../../../domain/material/materialOverview.ts';
import type { MaterialTree } from '../../../domain/material/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { MaterialDeps } from '../MaterialDeps.ts';
import { materialEntries } from '../materialEntries.ts';

const SESSIONS_FOR_SOLVE_RATE = 200;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetMaterialOverviewQuery = defineQuery<MaterialTree>()('GetMaterialOverview', schema, {
  access: 'parents',
});

export class GetMaterialOverviewQueryHandler implements RequestHandler<Input, MaterialTree> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<MaterialTree> {
    const [entries, subjects, goals, content, sessions, jobs, topics] = await Promise.all([
      materialEntries(this.deps, kidId),
      this.deps.subjects.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.content.read(kidId),
      this.deps.sessions.recent(kidId, SESSIONS_FOR_SOLVE_RATE),
      this.deps.runner.inbox(kidId),
      this.deps.topics.read(kidId),
    ]);
    return materialOverview({
      entries,
      subjects: subjects.list(),
      goals: goals.goals.map((g) => g.state),
      tasks: content.tasks,
      sessions,
      jobs,
      topics: topics.list(),
      fileName: uploadedName,
    });
  }
}
