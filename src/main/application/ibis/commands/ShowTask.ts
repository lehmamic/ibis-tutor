import { z } from 'zod';

import type { Task } from '../../../domain/content/types.ts';
import { DIRECTIONS } from '../../../domain/languages/types.ts';
import type { Practice } from '../../../domain/practice/Practice.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { homeworkNow, refuseHomework } from '../../methods/homeworkNow.ts';
import { audibleTasks, heardItems, listeningIn, taskToShow, wordToShow } from '../../methods/learningItems.ts';
import { kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { practiceSubject, runningPractice, showPractice } from '../runningPractice.ts';
import { putTask, type ShownTask } from '../showTask.ts';

export const showTaskArgs = {
  taskId: z.string().optional(),
  wordId: z.string().optional(),
  direction: z.enum(DIRECTIONS).optional(),
};

export const NOT_AUDIBLE =
  'This word has no listening direction: listening is off for the subject or this practice, or the word has no foreign side.';

// Why counted now: a round holds only the questions that are due, so the text must not wait for the others.
function withQuestionsHere(task: Task, audible: readonly Readonly<Task>[], practice: Practice): Task {
  const { listen } = task;
  if (!listen?.textId) return task;
  const here = audible.filter((t) => t.listen?.textId === listen.textId && (t.id === task.id || practice.hasMet(t.id)));
  return { ...task, listen: { ...listen, questions: here.length } };
}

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
    const subjects = listeningIn(content.subjects, practice.scope);
    const word = args.wordId
      ? content.words.find((w) => w.id === args.wordId && practice.allows(w, 'word', topics))
      : undefined;
    if (args.direction && word && !heardItems({ words: [word], subjects }).length) throw new Error(NOT_AUDIBLE);
    const audible = audibleTasks(content.tasks, subjects);
    const found = args.taskId
      ? audible.find((t) => t.id === args.taskId && practice.allows(t, 'task', topics))
      : undefined;
    const task = found
      ? withQuestionsHere(taskToShow(found, subjects), audible, practice)
      : word && wordToShow(word, args.direction, { words: content.words, subjects });
    if (!task) throw new Error('Not found. Use an id from next_round or list_tasks.');
    if (args.taskId) refuseHomework(task.question, await homeworkNow(this.deps, kidId));
    const shown = putTask(practice, task);
    await showPractice(this.deps, kidId, running);
    return shown;
  }
}
