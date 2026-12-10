import { z } from 'zod';

import type { SubjectWorkspace } from '../../../../shared/views/workspace.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { subjectWorkspace } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const GetSubjectWorkspaceQuery = defineQuery<SubjectWorkspace>()('GetSubjectWorkspace', schema, {
  access: 'parents',
});

export class GetSubjectWorkspaceQueryHandler implements RequestHandler<Input, SubjectWorkspace> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  handle({ kidId, subjectId }: Input): Promise<SubjectWorkspace> {
    return subjectWorkspace(this.deps, kidId, subjectId, 'all');
  }
}
