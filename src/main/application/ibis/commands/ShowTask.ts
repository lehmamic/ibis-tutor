import { z } from 'zod';

import { wordTask } from '../../../domain/content/pick.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { homeworkNow, refuseHomework } from '../../methods/homeworkNow.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceSubject, runningPractice, showPractice } from '../runningPractice.ts';
import { putTask, type ShownTask } from '../showTask.ts';

export const showTaskArgs = { taskId: z.string().optional(), wordId: z.string().optional() };

const schema = z.object({ kidId, token, args: z.object(showTaskArgs) });
type Input = z.output<typeof schema>;

export const ShowTaskCommand = defineCommand<ShownTask>()('ShowTask', schema);

export class ShowTaskCommandHandler implements RequestHandler<Input, ShownTask> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, token, args }: Input): Promise<ShownTask> {
    if (!!args.taskId === !!args.wordId) throw new Error('Give either taskId or wordId.');
    const running = await runningPractice(this.deps, token, kidId);
    const { practice } = running;
    await practiceSubject(this.deps, kidId, practice);
    const [content, book] = await Promise.all([this.deps.record.read(kidId), this.deps.topics.read(kidId)]);
    const topics = book.list();
    const word = args.wordId
      ? content.words.find((w) => w.id === args.wordId && practice.allows(w, 'word', topics))
      : undefined;
    const task = args.taskId
      ? content.tasks.find((t) => t.id === args.taskId && practice.allows(t, 'task', topics))
      : word && wordTask(word);
    if (!task) throw new Error('Not found. Use an id from next_round or list_tasks.');
    if (args.taskId) refuseHomework(task.question, await homeworkNow(this.deps, kidId));
    const shown = putTask(practice, task);
    await showPractice(this.deps, kidId, running);
    return shown;
  }
}
