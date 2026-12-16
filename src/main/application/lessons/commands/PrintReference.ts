import { z } from 'zod';

import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, requiredText } from '../../schemas.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { lessonPlace } from '../lessonPlace.ts';
import { closedDuringMockExam } from '../mockExam.ts';
import { loadReferenceView } from '../referenceView.ts';

const schema = z.object({ kidId, topicId: requiredText(60) });
type Input = z.output<typeof schema>;

export const PrintReferenceCommand = defineCommand<true>()('PrintReference', schema);

export class PrintReferenceCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps) {
    this.deps = deps;
  }

  async handle({ kidId, topicId }: Input): Promise<true> {
    await closedDuringMockExam(this.deps, kidId);
    const place = await lessonPlace(this.deps, kidId, topicId);
    const sheet = (await this.deps.references.read(kidId)).ready(place.onTopic);
    const view = await loadReferenceView(this.deps, kidId, sheet);
    const pdf = await this.deps.printer.printReference(kidId, view);
    await this.deps.afterCommit.run(kidId, () => this.deps.opener.open(pdf));
    return true;
  }
}
