import { z } from 'zod';

import type { Mission } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { missionParts } from '../missionArgs.ts';
import { knownSubject } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20), ...missionParts });
type Input = z.output<typeof schema>;

export const SetMissionCommand = defineCommand<Mission>()('SetMission', schema, { access: 'parents' });

export class SetMissionCommandHandler implements RequestHandler<Input, Mission> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, ...parts }: Input): Promise<Mission> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    const book = await this.deps.missions.load(kidId);
    return book.confirm(subject.id, parts, 'parents', { today: this.deps.clock.today(), now: this.deps.clock.now() });
  }
}
