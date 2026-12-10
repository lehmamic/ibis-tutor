import { z } from 'zod';

import type { SubjectMissionView } from '../../../../shared/views/workspace.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { subjectWorkspace } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const GetSubjectMissionQuery = defineQuery<SubjectMissionView>()('GetSubjectMission', schema);

export class GetSubjectMissionQueryHandler implements RequestHandler<Input, SubjectMissionView> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<SubjectMissionView> {
    const { mission, missionPostponed, gaps } = await subjectWorkspace(this.deps, kidId, subjectId, 'active');
    return { mission, missionPostponed, gaps };
  }
}
