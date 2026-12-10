import { z } from 'zod';

import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { listed } from '../../records/listed.ts';
import { kidId, requiredText, token } from '../../schemas.ts';
import { subjectWorkspace } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const getWorkspaceArgs = { subjectId: requiredText(20) };

const schema = z.object({ kidId, token, ...getWorkspaceArgs });
type Input = z.output<typeof schema>;

export const GetWorkspaceQuery = defineQuery<object>()('GetWorkspace', schema);

export class GetWorkspaceQueryHandler implements RequestHandler<Input, object> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<object> {
    const workspace = await subjectWorkspace(this.deps, kidId, subjectId, 'active');
    return { ...workspace, records: workspace.records.map(listed) };
  }
}
