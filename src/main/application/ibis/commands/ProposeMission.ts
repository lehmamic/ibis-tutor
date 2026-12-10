import { z } from 'zod';

import { cleanMission } from '../../../domain/workspace/MissionBook.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText, text, token } from '../../schemas.ts';
import { missionParts } from '../../workspace/missionArgs.ts';
import { knownSubject } from '../../workspace/workspace.ts';
import { clip } from '../clip.ts';
import { FORM_SHOWN } from '../forms.ts';
import type { IbisDeps } from '../IbisDeps.ts';

export const proposeMissionArgs = { subjectId: requiredText(20), text: text(500), ...missionParts };

const schema = z.object({ kidId, token, args: z.object(proposeMissionArgs) });
type Input = z.output<typeof schema>;

// Why no UnitOfWork: it only shows the mission in the panel; the kid's «Ja» saves it (AnswerIbisForm).
export const ProposeMissionCommand = defineCommand<string>()('ProposeMission', schema, { unitOfWork: false });

export class ProposeMissionCommandHandler implements RequestHandler<Input, string> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<string> {
    const talk = this.deps.ibis.talk(token, kidId);
    const { subjectId, text, ...parts } = args;
    const subject = await knownSubject(this.deps.workspace, kidId, subjectId);
    const mission = cleanMission(parts);
    const form = { kind: 'mission' as const, subjectId: subject.id, subject: subject.name, mission };
    if (!talk.showForm(clip(text, 500) || 'Passt diese Mission für dich?', form))
      throw new Error('The kid is practising right now.');
    return FORM_SHOWN;
  }
}
