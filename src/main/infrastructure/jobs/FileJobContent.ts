import type { IJobContent } from '../../application/abstractions/IJobContent.ts';
import type { Task, Word } from '../../domain/content/types.ts';
import type { Job } from '../../domain/material/types.ts';
import { kidExists, readKidFile, writeKidFile } from '../persistence/storage.ts';

const fromJob = (job: Readonly<Job>) => (x: { jobId?: string }) => x.jobId === job.id;

export class FileJobContent implements IJobContent {
  kidExists(kidId: string): Promise<boolean> {
    return kidExists(kidId);
  }

  // Why each file is checked on its own (by jobId, never by title): after a half saved approval (the app stopped in
  // between, the job still waits) a second approval adds only what is missing.
  async addToPractice(kidId: string, job: Readonly<Job>): Promise<void> {
    const result = job.result;
    if (!result) return;
    const stamp = Date.now().toString(36);
    const source = job.title;
    const origin = {
      jobId: job.id,
      ...(job.materialId ? { materialId: job.materialId } : {}),
      ...(job.topicId ? { topicId: job.topicId } : {}),
    };
    const words: Word[] = await readKidFile(kidId, 'words.json', []);
    if (!words.some(fromJob(job)) && result.words.length) {
      result.words.forEach((w, i) =>
        words.push({
          id: `w-${stamp}-${i}`,
          subject: job.subjectId,
          question: w.question,
          answer: w.answer,
          source,
          ...(job.topics?.[0] ? { topic: job.topics[0] } : {}),
          ...origin,
        }),
      );
      await writeKidFile(kidId, 'words.json', words);
    }
    const tasks: Task[] = await readKidFile(kidId, 'tasks.json', []);
    if (!tasks.some(fromJob(job)) && result.tasks.length) {
      result.tasks.forEach((t, i) =>
        tasks.push({ ...t, id: `t-${stamp}-${i}`, subject: job.subjectId, source, ...origin }),
      );
      await writeKidFile(kidId, 'tasks.json', tasks);
    }
  }

  async inPractice(kidId: string, job: Readonly<Job>): Promise<boolean> {
    const result = job.result;
    if (!result || (!result.words.length && !result.tasks.length)) return false;
    const [words, tasks] = await Promise.all([
      readKidFile(kidId, 'words.json', []),
      readKidFile(kidId, 'tasks.json', []),
    ]);
    return (!result.words.length || words.some(fromJob(job))) && (!result.tasks.length || tasks.some(fromJob(job)));
  }
}
