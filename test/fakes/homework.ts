import type { HomeworkTask, Job } from '../../src/main/domain/material/types.ts';
import { TODAY } from './goals.ts';

export const homeworkTask = (question: string, over: Partial<HomeworkTask> = {}): HomeworkTask => ({
  n: '1',
  question,
  reading: 'clear',
  ...over,
});

export const homeworkJob = (questions: string[], over: Partial<Job> = {}): Job => ({
  id: 'job-hw',
  kind: 'photo-reading',
  materialId: 'm-hw',
  file: '',
  subjectId: 'ma',
  subject: 'Mathe',
  topicId: 'tp-m',
  title: 'Rechnen',
  status: 'waiting',
  created: `${TODAY}T08:00:00.000Z`,
  homework: { reading: { tasks: questions.map((q, i) => homeworkTask(q, { n: String(i + 1) })) } },
  ...over,
});
