import { z } from 'zod';

import { GAP_LENGTH } from '../../../domain/workspace/SourceNotes.ts';
import type { ReportedGap } from '../../../domain/workspace/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText, text, token } from '../../schemas.ts';
import { knownSubject, knownTopic } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

export const noteGapArgs = { subjectId: requiredText(20), topicId: filledText(60), text: text(GAP_LENGTH) };

const schema = z.object({ kidId, token, ...noteGapArgs });
type Input = z.output<typeof schema>;

export const NoteGapCommand = defineCommand<ReportedGap>()('NoteGap', schema);

export class NoteGapCommandHandler implements RequestHandler<Input, ReportedGap> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, topicId, text }: Input): Promise<ReportedGap> {
    const subject = await knownSubject(this.deps, kidId, subjectId);
    const topic = await knownTopic(this.deps, kidId, subject.id, topicId);
    const fresh = { id: this.deps.ids.newId('gap'), now: this.deps.clock.now() };
    return (await this.deps.sources.load(kidId)).reportGap(subject.id, topic, text, 'ibis', fresh);
  }
}
