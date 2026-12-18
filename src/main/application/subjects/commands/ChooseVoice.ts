import { z } from 'zod';

import type { Subject } from '../../../domain/kids/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, oneLanguage, SUBJECT_ID_LENGTH, text } from '../../schemas.ts';
import type { SubjectDeps } from '../SubjectDeps.ts';

const VOICE_NAME_LENGTH = 120;

const schema = z.object({
  kidId,
  subjectId: text(SUBJECT_ID_LENGTH),
  tag: oneLanguage,
  voice: filledText(VOICE_NAME_LENGTH),
});
type Input = z.output<typeof schema>;

export const ChooseVoiceCommand = defineCommand<Subject>()('ChooseVoice', schema, {
  access: 'parents',
  contentLock: () => true,
});

export class ChooseVoiceCommandHandler implements RequestHandler<Input, Subject> {
  private readonly deps: SubjectDeps;

  constructor(deps: SubjectDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, tag, voice }: Input): Promise<Subject> {
    return (await this.deps.subjects.load(kidId)).chooseVoice(subjectId, tag, voice);
  }
}
