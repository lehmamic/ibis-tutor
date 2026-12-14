import type { Task } from '../../domain/content/types.ts';

export const plainQuestion = (task: Pick<Task, 'question'>): string =>
  task.question.map((part) => (typeof part === 'string' ? part : part.big)).join('');
