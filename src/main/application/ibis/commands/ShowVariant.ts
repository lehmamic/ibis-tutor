import { z } from 'zod';

import { makeVariant, variantId } from '../../../domain/content/variant.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { variantArgs } from '../../content/taskArgs.ts';
import { homeworkNow, refuseHomework } from '../../methods/homeworkNow.ts';
import { taskToShow } from '../../methods/learningItems.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceSubject, runningPractice, showPractice } from '../runningPractice.ts';
import { putTask, type ShownTask } from '../showTask.ts';

export const showVariantArgs = { baseTaskId: z.string(), ...variantArgs };

const schema = z.object({ kidId, token, args: z.object(showVariantArgs) });
type Input = z.output<typeof schema>;

export const ShowVariantCommand = defineCommand<ShownTask>()('ShowVariant', schema);

export class ShowVariantCommandHandler implements RequestHandler<Input, ShownTask> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<ShownTask> {
    const running = await runningPractice(this.deps, token, kidId);
    const { practice } = running;
    const subject = await practiceSubject(this.deps, kidId, practice);
    const [content, book] = await Promise.all([this.deps.record.read(kidId), this.deps.topics.read(kidId)]);
    const topics = book.list();
    const base = content.tasks.find((t) => t.id === args.baseTaskId && practice.allows(t, 'task', topics));
    if (!base)
      throw new Error('A variant needs an approved task as its base. Use a taskId from next_round or list_tasks.');
    const variant = {
      ...makeVariant(base, args, subject),
      id: variantId(base.id, practice.shownCount + 1),
      subject: subject.id,
    };
    refuseHomework(variant.question, await homeworkNow(this.deps, kidId));
    const shown = putTask(practice, taskToShow(variant, content.subjects), base.id);
    await showPractice(this.deps, kidId, running);
    return shown;
  }
}
